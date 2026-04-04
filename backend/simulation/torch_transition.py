"""
AgentTorch-style state transition module.

STATE_FIELDS defines the fixed-dimension float vector encoding simulation state.
All values are normalized before entering the network; deltas are un-normalized
on the way out.

  Index  Field                   Normalization scale
  -----  ----------------------  ----------------------------------------------
  0      rating                  / 5.0
  1      review_count            / config["ref_review_scale"]
  2      budget                  / config["starting_budget"]
  3      competitor_top_rating   / 5.0
  4      loyalty_boost           / 2.0
  5      quality_boost           / 2.0
  6      visit_multiplier        / 3.0
  7      price_level             / 4.0
  8      tick_fraction           1.0  (already [0, 1])

Action vector layout:
  [one_hot(action_type, vocab_size) | param_0 | param_1 | param_2 | param_3]

  one_hot: index into WorldConfig.action_vocab, -1 (all zeros) for no action.
  param slots: first N_PARAM_SLOTS numeric param values from action.params,
               sorted by key (deterministic), self-normalized via tanh(v/scale)
               where scale = max(1.0, max|params|). Unknown params → 0.0.

Network: MLP with Tanh activations. Xavier uniform init. Inference-only in v1.
  Input  : concat(state_vec, action_vec)
  Output : state_delta, same dim as state_vec
  Applied: state_vec_next = state_vec + scale_factor * delta
           (only applied to SOFT_FIELD indices; hard fields use explicit rules)
"""

import math
from typing import Optional

import torch
import torch.nn as nn

from schemas import Action

# ---------------------------------------------------------------------------
# State feature layout
# ---------------------------------------------------------------------------

STATE_FIELDS: list[str] = [
    "rating",               # 0
    "review_count",         # 1
    "budget",               # 2
    "competitor_top_rating",# 3
    "loyalty_boost",        # 4
    "quality_boost",        # 5
    "visit_multiplier",     # 6
    "price_level",          # 7
    "tick_fraction",        # 8
]

STATE_DIM: int = len(STATE_FIELDS)

# Indices of "soft" fields that the net's delta is applied to.
# Hard fields (rating, review_count, budget, competitor_top_rating, tick_fraction)
# are updated through explicit rules in substeps.py.
SOFT_FIELD_INDICES: list[int] = [4, 5, 6, 7]  # loyalty_boost, quality_boost, visit_multiplier, price_level

N_PARAM_SLOTS: int = 4

# Scale factor applied to net output before adding to state (keeps random-init
# perturbations small so explicit dynamics dominate in v1).
NET_DELTA_SCALE: float = 0.02


# ---------------------------------------------------------------------------
# Network
# ---------------------------------------------------------------------------

class StateTransitionNet(nn.Module):
    """
    Maps (state_vec, action_vec) → state_delta.

    Architecture: MLP with Tanh activations, Xavier uniform weight init,
    zero bias init. Designed to be extended with a training loop in v2 —
    in v1 acts as a stochastic perturbation layer.

    Args:
        vocab_size:   Number of action types in WorldConfig.action_vocab.
        hidden_dims:  Sequence of hidden layer widths.
    """

    def __init__(
        self,
        vocab_size: int,
        hidden_dims: tuple[int, ...] = (64, 32),
    ) -> None:
        super().__init__()
        action_dim = vocab_size + N_PARAM_SLOTS
        input_dim = STATE_DIM + action_dim

        layers: list[nn.Module] = []
        prev = input_dim
        for h in hidden_dims:
            layers += [nn.Linear(prev, h), nn.Tanh()]
            prev = h
        layers.append(nn.Linear(prev, STATE_DIM))
        self.net = nn.Sequential(*layers)

        # Xavier uniform init for all Linear layers; zero bias
        for m in self.modules():
            if isinstance(m, nn.Linear):
                nn.init.xavier_uniform_(m.weight)
                nn.init.zeros_(m.bias)

    def forward(
        self,
        state_vec: torch.Tensor,
        action_vec: torch.Tensor,
    ) -> torch.Tensor:
        x = torch.cat([state_vec, action_vec], dim=-1)
        return self.net(x)


# ---------------------------------------------------------------------------
# Encoding helpers
# ---------------------------------------------------------------------------

def _normalization_scales(config: dict) -> list[float]:
    """
    Returns per-field normalization scales, derived purely from config values.
    Order matches STATE_FIELDS.
    """
    return [
        5.0,                                        # rating
        float(config["ref_review_scale"]),          # review_count
        float(config["starting_budget"]),           # budget
        5.0,                                        # competitor_top_rating
        2.0,                                        # loyalty_boost
        2.0,                                        # quality_boost
        3.0,                                        # visit_multiplier
        4.0,                                        # price_level
        1.0,                                        # tick_fraction
    ]


def encode_state(state: dict, config: dict) -> torch.Tensor:
    """
    Convert the state dict to a normalized float tensor of shape [STATE_DIM].
    Missing keys default to 0.0.
    """
    scales = _normalization_scales(config)
    vec = [
        float(state.get(field, 0.0)) / max(scales[i], 1e-6)
        for i, field in enumerate(STATE_FIELDS)
    ]
    return torch.tensor(vec, dtype=torch.float32)


def decode_delta(delta_tensor: torch.Tensor, config: dict) -> dict[str, float]:
    """
    Convert a normalized delta tensor back to un-normalized per-field deltas.
    Returns a dict keyed by STATE_FIELDS.
    """
    scales = _normalization_scales(config)
    return {
        field: delta_tensor[i].item() * scales[i]
        for i, field in enumerate(STATE_FIELDS)
    }


def encode_action(
    action: Optional[Action],
    action_type_to_idx: dict[str, int],
    vocab_size: int,
) -> torch.Tensor:
    """
    Encode an Action (or None) as a float vector:
      [one_hot(type, vocab_size) | param_0 | ... | param_{N_PARAM_SLOTS-1}]

    Params are extracted from action.params, sorted by key for determinism,
    and self-normalized: each value v → tanh(v / max(1.0, max_abs(all params))).
    This normalization is generic and does not depend on any scenario constant.
    """
    one_hot = torch.zeros(vocab_size)
    param_vec = torch.zeros(N_PARAM_SLOTS)

    if action is None:
        return torch.cat([one_hot, param_vec])

    # One-hot encode action type
    idx = action_type_to_idx.get(action.type, -1)
    if 0 <= idx < vocab_size:
        one_hot[idx] = 1.0

    # Extract numeric params, sorted by key for determinism
    numeric_pairs = sorted(
        [(k, float(v)) for k, v in action.params.items() if isinstance(v, (int, float))],
        key=lambda kv: kv[0],
    )
    numeric_vals = [v for _, v in numeric_pairs[:N_PARAM_SLOTS]]

    if numeric_vals:
        max_abs = max(abs(v) for v in numeric_vals)
        scale = max(max_abs, 1.0)
        for i, v in enumerate(numeric_vals):
            param_vec[i] = math.tanh(v / scale)

    return torch.cat([one_hot, param_vec])
