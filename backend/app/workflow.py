"""One shape for every workflow: a transition table keyed by (status, action).

A route never checks a status itself. It asks `apply` to move a record, which raises 409 when the
table has no entry and 403 when the actor may not take it, and it reports `actions` from `available`.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum

from fastapi import HTTPException

from app.users import Actor, Perm


@dataclass(frozen=True)
class Transition[S: StrEnum]:
    """`to` lists every status the action may lead to; more than one means a side effect picks.

    `anyone` opens the action to every visitor. With none of `perm`, `owner` or `anyone`, only the
    system takes the action (an order completing, say).
    """

    to: tuple[S, ...]
    perm: Perm | None = None
    owner: bool = False
    anyone: bool = False

    def allows(self, actor: Actor, is_owner: bool) -> bool:
        return (
            self.anyone
            or actor.system
            or (self.perm is not None and self.perm in actor.perms)
            or (self.owner and is_owner)
        )


type Table[S: StrEnum, A: StrEnum] = Mapping[tuple[S, A], Transition[S]]


def available[S: StrEnum, A: StrEnum](table: Table[S, A], status: S, actor: Actor, is_owner: bool = False) -> list[A]:
    return [action for (src, action), t in table.items() if src == status and t.allows(actor, is_owner)]


def apply[S: StrEnum, A: StrEnum](
    table: Table[S, A], status: S, action: A, actor: Actor, is_owner: bool = False, to: S | None = None
) -> S:
    transition = table.get((status, action))
    if transition is None:
        raise HTTPException(409, "Thao tác này không hợp lệ ở trạng thái hiện tại.")
    if not transition.allows(actor, is_owner):
        raise HTTPException(403, "Bạn không có quyền thực hiện thao tác này.")
    if to is None:
        if len(transition.to) != 1:
            raise ValueError(f"{action} needs an explicit target among {transition.to}")
        return transition.to[0]
    if to not in transition.to:
        raise ValueError(f"{action} cannot lead to {to}")
    return to
