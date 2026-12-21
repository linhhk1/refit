"""What ReFit accepts: the item types, their combo groups and the districts it serves. One registry each."""

from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum


class Group(StrEnum):
    hoc_tap = "hoc_tap"
    sua_soan = "sua_soan"
    compact = "compact"  # sold singly, never in a combo


GROUP_NAMES = {Group.hoc_tap: "Combo góc học tập", Group.sua_soan: "Combo góc sửa soạn", Group.compact: "Đồ nhỏ gọn"}
COMBO_GROUPS = (Group.hoc_tap, Group.sua_soan)
COMBO_MIN_ITEMS = 3


class ItemType(StrEnum):
    """The value is the type code inside a listing code, RF-<type>-NNNN."""

    BH = "BH"
    GH = "GH"
    DB = "DB"
    KS = "KS"
    GT = "GT"
    GL = "GL"
    GB = "GB"
    KG = "KG"
    GX = "GX"
    BG = "BG"
    TN = "TN"
    HD = "HD"


@dataclass(frozen=True)
class TypeInfo:
    name: str
    group: Group
    core: bool = False


TYPES: dict[ItemType, TypeInfo] = {
    ItemType.BH: TypeInfo("Bàn học/bàn làm việc", Group.hoc_tap, core=True),
    ItemType.GH: TypeInfo("Ghế", Group.hoc_tap, core=True),
    ItemType.DB: TypeInfo("Đèn bàn", Group.hoc_tap),
    ItemType.KS: TypeInfo("Kệ/tủ sách", Group.hoc_tap),
    ItemType.GT: TypeInfo("Giá/cây treo quần áo", Group.sua_soan, core=True),
    ItemType.GL: TypeInfo("Gương toàn thân", Group.sua_soan, core=True),
    ItemType.GB: TypeInfo("Gương để bàn", Group.sua_soan),
    ItemType.KG: TypeInfo("Kệ để giày", Group.sua_soan),
    ItemType.GX: TypeInfo("Ghế xếp", Group.sua_soan),
    ItemType.BG: TypeInfo("Bàn gấp/bàn nhỏ", Group.compact),
    ItemType.TN: TypeInfo("Tủ nhựa/hộc kéo", Group.compact),
    ItemType.HD: TypeInfo("Hộp đựng/móc treo", Group.compact),
}


def core_types(group: Group) -> frozenset[ItemType]:
    return frozenset(t for t, info in TYPES.items() if info.group == group and info.core)


def combo_ok(group: Group, types: Iterable[ItemType]) -> bool:
    """A combo holds the group's core types and at least three items, all of that group."""
    chosen = list(types)
    if group not in COMBO_GROUPS or any(TYPES[t].group != group for t in chosen):
        return False
    return core_types(group) <= set(chosen) and len(chosen) >= COMBO_MIN_ITEMS


def combo_group(types: Iterable[ItemType]) -> Group | None:
    """The combo group a set of rows forms, or None when the rows are not a valid combo."""
    chosen = list(types)
    return next((g for g in COMBO_GROUPS if combo_ok(g, chosen)), None)


class District(StrEnum):
    caugiay = "caugiay"
    dongda = "dongda"
    haibatrung = "haibatrung"
    thanhxuan = "thanhxuan"
    namtuliem = "namtuliem"
    bactuliem = "bactuliem"
    badinh = "badinh"
    hadong = "hadong"


DISTRICT_NAMES = {
    District.caugiay: "Cầu Giấy",
    District.dongda: "Đống Đa",
    District.haibatrung: "Hai Bà Trưng",
    District.thanhxuan: "Thanh Xuân",
    District.namtuliem: "Nam Từ Liêm",
    District.bactuliem: "Bắc Từ Liêm",
    District.badinh: "Ba Đình",
    District.hadong: "Hà Đông",
}
