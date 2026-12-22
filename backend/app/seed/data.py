# ruff: noqa: E501
"""The demo dataset of the marketplace brief (section 2), as one consistent set of records.

Dates are the design's own, around Sunday 13 December 2026; the loader shifts them to the seeding day.
Every listing's commission, listed price and day x/14 are derived from these rows, never typed in.
"""

from datetime import date, datetime

PASSWORD = "refit2026"
DESIGN_TODAY = date(2026, 12, 13)


def d(month: int, day: int, year: int = 2026) -> date:
    return date(year, month, day)


def t(month: int, day: int, hour: int = 9, minute: int = 0, year: int = 2026) -> datetime:
    return datetime(year, month, day, hour, minute)


# fmt: off

# Users --------------------------------------------------------------------------------------------

INSPECTOR_AREAS = ["caugiay", "dongda", "namtuliem", "bactuliem"]

USERS = [
    {"code": "S-01", "name": "Đặng Hải Yến", "email": "admin@refit.vn", "role": "admin", "created": d(3, 2)},
    {"code": "S-04", "name": "Lê Quang Huy", "email": "huy.le@refit.vn", "role": "inspector", "districts": INSPECTOR_AREAS, "created": d(4, 10)},
    {"code": "S-06", "name": "Nguyễn Đức Long", "email": "long.nguyen@refit.vn", "role": "inspector", "districts": ["haibatrung", "thanhxuan", "hadong"], "created": d(5, 6)},
    {"code": "S-07", "name": "Phạm Minh Tú", "email": "tu.pham@refit.vn", "role": "inspector", "districts": ["badinh", "dongda"], "created": d(6, 1)},
    {"code": "S-08", "name": "Trịnh Mai", "email": "mai.trinh@refit.vn", "role": "ops", "created": d(6, 15)},
    {"code": "S-09", "name": "Bùi An", "email": "an.bui@refit.vn", "role": "courier", "created": d(7, 1)},
    # Buyers.
    {"code": "U-1041", "name": "Nguyễn Minh Anh", "phone": "0912345678", "email": "minhanh.nguyen@example.com", "role": "buyer", "district": "namtuliem", "created": d(9, 14)},
    {"code": "U-1088", "name": "Đỗ Thị Hạnh", "phone": "0936220114", "role": "buyer", "district": "dongda", "created": d(10, 2)},
    {"code": "U-1102", "name": "Lý Gia Bảo", "phone": "0978301552", "role": "buyer", "district": "badinh", "created": d(10, 19)},
    {"code": "U-1127", "name": "Vũ Thanh Tâm", "phone": "0904118760", "role": "buyer", "district": "haibatrung", "status": "locked", "created": d(11, 28)},
    {"code": "U-1129", "name": "Đỗ Hải Yến", "phone": "0936220815", "role": "buyer", "district": "hadong", "created": d(11, 30)},
    {"code": "U-1131", "name": "Lê Minh Đức", "phone": "0912778090", "role": "buyer", "district": "caugiay", "created": d(12, 2)},
    {"code": "U-1133", "name": "Phạm Thu Trang", "phone": "0904556120", "role": "buyer", "district": "dongda", "created": d(12, 8)},
    {"code": "U-1135", "name": "Trần Quang Huy", "phone": "0987112334", "role": "buyer", "district": "thanhxuan", "created": d(12, 10)},
    # Sellers: one per district, so "Người bán ở <quận>" tells them apart.
    {"code": "P-0207", "name": "Trần Văn Bình", "phone": "0987654321", "email": "binh.tran@example.com", "role": "seller", "district": "caugiay", "verified": True, "created": d(8, 12)},
    {"code": "P-0219", "name": "Phạm Thu Hà", "phone": "0915402330", "role": "seller", "district": "haibatrung", "verified": True, "created": d(10, 20)},
    {"code": "P-0225", "name": "Hoàng Lan", "phone": "0903441287", "role": "seller", "district": "hadong", "verified": True, "created": d(11, 2)},
    {"code": "P-0228", "name": "Vũ Thanh Bình", "phone": "0975300114", "role": "seller", "district": "dongda", "verified": True, "created": d(11, 5)},
    {"code": "P-0231", "name": "Ngô Thùy Linh", "phone": "0935567788", "role": "seller", "district": "thanhxuan", "created": d(11, 9)},
    {"code": "P-0233", "name": "Hoàng Văn Nam", "phone": "0977111222", "role": "seller", "district": "namtuliem", "created": d(11, 11)},
]

PAYOUT_ACCOUNTS = [("P-0207", "VCB", "0071000184821", "TRAN VAN BINH")]

# The buyer's address book: owner, receiver, phone, district, detail, default.
ADDRESSES = [
    ("U-1041", "Nguyễn Minh Anh", "0912345678", "namtuliem", "Ký túc xá Mỹ Đình", True),
    ("U-1041", "Nguyễn Minh Anh", "0912345678", "caugiay", "Số 8 ngõ 175 Xuân Thủy", False),
]

SELLER_ADDRESSES = {
    "P-0207": "Phố Dịch Vọng, Cầu Giấy",
    "P-0219": "Ngõ 15 Minh Khai, Hai Bà Trưng",
    "P-0225": "Ngõ 23 Vạn Phúc, Hà Đông",
    "P-0228": "Ngõ 12 Chùa Láng, Đống Đa",
    "P-0231": "Phố Nguyễn Trãi, Thanh Xuân",
    "P-0233": "Ngõ 40 Mễ Trì, Nam Từ Liêm",
}

# Appointments: code, seller, visit day, slot, status, inspector --------------------------------------

APPOINTMENTS = [
    ("LH-2380", "P-0207", d(11, 9), "morning", "done", "S-04"),
    ("LH-2382", "P-0219", d(11, 14), "evening", "done", "S-06"),
    ("LH-2395", "P-0207", d(11, 27), "afternoon", "done", "S-04"),
    ("LH-2398", "P-0225", d(11, 30), "morning", "done", "S-06"),
    ("LH-2399", "P-0231", d(12, 1), "afternoon", "done", "S-06"),
    ("LH-2401", "P-0207", d(11, 30), "evening", "done", "S-04"),
    ("LH-2403", "P-0233", d(12, 3), "morning", "done", "S-04"),
    ("LH-2404", "P-0219", d(12, 5), "afternoon", "done", "S-06"),
    ("LH-2405", "P-0231", d(12, 6), "morning", "done", "S-06"),
    ("LH-2406", "P-0228", d(12, 8), "afternoon", "done", "S-07"),
    ("LH-2409", "P-0219", d(12, 10), "morning", "done", "S-06"),
    ("LH-2410", "P-0233", d(12, 11), "evening", "done", "S-04"),
    ("LH-2412", "P-0207", d(12, 12), "afternoon", "done", "S-04"),
    ("LH-2415", "P-0207", d(12, 15), "morning", "new", None),
]

# Listings -----------------------------------------------------------------------------------------
# code, appointment, type, title, grade, seller price, live on, status, defects, photos, defect criterion
# Grade follows the ten criteria: B has 1–2 "Có lỗi", C has three; `defect criterion` is the index in
# pricing.QC_CRITERIA where the recorded defect belongs.

SURFACE, RAILS, SCREWS, BALANCE = 5, 4, 2, 3

LISTINGS = [
    # Live (day x/14 on 13/12 = 13/12 - live on + 1).
    ("RF-BH-0142", "LH-2401", "BH", "Bàn học gỗ sồi 100×50", "A", 600_000, d(12, 5), "live", [], ["listing-rf-bh-0142"], SURFACE),
    ("RF-GH-0151", "LH-2406", "GH", "Ghế xoay lưới có tựa đầu", "B", 340_000, d(12, 10), "live", ["Vết xước nhẹ ở tay vịn"], ["listing-rf-gh-0151"], SURFACE),
    ("RF-DB-0163", "LH-2405", "DB", "Đèn bàn LED kẹp bàn", "A", 120_000, d(12, 8), "live", [], ["listing-rf-db-0163"], SURFACE),
    ("RF-KS-0170", "LH-2395", "KS", "Kệ sách gỗ 4 tầng tháo lắp", "B", 300_000, d(11, 28), "live", ["Ố nhẹ mặt kệ dưới"], ["listing-rf-ks-0170", "defect-rf-ks-0170"], SURFACE),
    ("RF-BH-0188", "LH-2409", "BH", "Bàn làm việc chân sắt 120×60", "C", 500_000, d(12, 11), "live", ["Vết xước dài 12 cm trên mặt bàn"], ["listing-rf-bh-0188", "defect-rf-bh-0188"], SURFACE),
    ("RF-GH-0192", "LH-2409", "GH", "Ghế gỗ tựa lưng cong", "A", 260_000, d(12, 11), "live", [], ["listing-rf-gh-0192"], SURFACE),
    ("RF-GT-0210", "LH-2406", "GT", "Giá treo quần áo chữ A gỗ thông", "A", 280_000, d(12, 9), "live", [], ["listing-rf-gt-0210"], SURFACE),
    ("RF-GL-0215", "LH-2406", "GL", "Gương toàn thân khung gỗ 160 cm", "B", 400_000, d(12, 9), "live", ["Tróc sơn nhỏ ở góc khung"], ["listing-rf-gl-0215", "defect-rf-gl-0215"], SURFACE),
    ("RF-KG-0222", "LH-2405", "KG", "Kệ giày 5 tầng", "A", 200_000, d(12, 7), "live", [], ["listing-rf-kg-0222"], SURFACE),
    ("RF-GB-0230", "LH-2405", "GB", "Gương để bàn tròn xoay", "A", 100_000, d(12, 7), "live", [], ["listing-rf-gb-0230"], SURFACE),
    ("RF-GT-0241", "LH-2398", "GT", "Cây treo đồ kim loại", "C", 160_000, d(12, 3), "live", ["Sơn bong nhẹ ở chân đế"], ["listing-rf-gt-0241", "defect-rf-gt-0241"], SURFACE),
    ("RF-TN-0256", "LH-2410", "TN", "Tủ nhựa 5 ngăn kéo", "B", 360_000, d(12, 12), "live", ["Ngăn trên cùng hơi rít"], ["listing-rf-tn-0256"], RAILS),
    ("RF-HD-0262", "LH-2404", "HD", "Bộ 3 hộp đựng đồ có nắp", "A", 120_000, d(12, 6), "live", [], ["listing-rf-hd-0262"], SURFACE),
    ("RF-BH-0276", "LH-2403", "BH", "Bàn học có giá sách", "B", 700_000, d(12, 4), "live", ["Vết bút bi mờ ở hông bàn"], ["listing-rf-bh-0276"], SURFACE),
    ("RF-GH-0277", "LH-2403", "GH", "Ghế đệm nỉ", "B", 240_000, d(12, 4), "live", ["Đệm hơi xẹp"], ["listing-rf-gh-0277"], SURFACE),
    ("RF-DB-0201", "LH-2403", "DB", "Đèn bàn chống cận", "B", 180_000, d(12, 4), "live", ["Vết dùng nhẹ trên bề mặt"], ["listing-rf-db-0201"], SURFACE),
    # Inspected 12/12, waiting for Bình to accept the price breakdown.
    ("RF-BG-0250", "LH-2412", "BG", "Bàn gấp mini mặt gỗ", "A", 180_000, None, "inspected", [], ["listing-rf-bg-0250"], SURFACE),
    # Sold.
    ("RF-GX-0236", "LH-2401", "GX", "Ghế xếp gỗ nhỏ", "B", 140_000, d(12, 1), "sold", ["Vết dùng nhẹ trên mặt ghế"], ["listing-rf-gx-0236"], SURFACE),
    ("RF-TN-0219", "LH-2399", "TN", "Tủ nhựa 3 ngăn", "A", 180_000, d(12, 2), "sold", [], ["listing-rf-tn-0219"], SURFACE),
    ("RF-GT-0118", "LH-2380", "GT", "Giá treo quần áo", "A", 250_000, d(11, 10), "sold", [], ["listing-rf-gt-0118"], SURFACE),
    ("RF-BH-0244", "LH-2398", "BH", "Bàn học trắng 80 cm chân kim loại", "A", 500_000, d(12, 1), "sold", [], ["combo-ht03"], SURFACE),
    ("RF-GH-0245", "LH-2398", "GH", "Ghế kim loại đen", "A", 330_000, d(12, 1), "sold", [], ["combo-ht03"], SURFACE),
    ("RF-DB-0246", "LH-2398", "DB", "Đèn bàn nhỏ màu đen", "A", 175_000, d(12, 1), "sold", [], ["combo-ht03"], SURFACE),
    # Returned: DT-1046 accepted, back to its seller.
    ("RF-DB-0158", "LH-2382", "DB", "Đèn bàn gấp", "A", 100_000, d(11, 15), "returned", [], ["listing-rf-db-0158"], SURFACE),
]

# Length, width, height (cm), weight (kg), material, then a short description. Heights take the tallest setting;
# a lamp or a round mirror gets its base as length and width. Every listing, listed or not, has a row.

LISTING_DETAILS = {
    "RF-BH-0142": (100, 50, 75, 18, "Gỗ sồi tự nhiên", "Bàn học gỗ sồi mặt rộng, đủ chỗ cho laptop và sách vở. Mặt bàn phẳng, chân chắc, không cập kênh."),
    "RF-GH-0151": (62, 60, 125, 12, "Lưới thoáng khí, chân nhựa có bánh xe", "Ghế xoay lưng lưới có tựa đầu, chỉnh được độ cao. Tay vịn có vết xước nhẹ, không ảnh hưởng khi ngồi."),
    "RF-DB-0163": (18, 15, 52, 1.2, "Hợp kim nhôm, ánh sáng vàng ấm", "Đèn LED kẹp cạnh bàn, cần đèn xoay linh hoạt. Ánh sáng vàng ấm, dịu mắt khi học buổi tối."),
    "RF-KS-0170": (60, 28, 120, 14, "Gỗ công nghiệp phủ melamine", "Kệ sách 4 tầng tháo lắp được, dễ mang khi chuyển phòng. Mặt kệ dưới có vết ố nhẹ."),
    "RF-BH-0188": (120, 60, 75, 22, "Mặt gỗ công nghiệp, chân sắt sơn tĩnh điện", "Bàn làm việc mặt rộng, chân sắt vững. Mặt bàn có một vết xước dài 12 cm, vẫn dùng bình thường."),
    "RF-GH-0192": (45, 44, 78, 6, "Gỗ cao su sơn bóng", "Ghế gỗ tựa lưng cong ôm lưng, ngồi học lâu không mỏi. Khung chắc, mặt ghế còn bóng đẹp."),
    "RF-GT-0210": (80, 45, 150, 9, "Gỗ thông tự nhiên", "Giá treo quần áo chữ A có thanh treo và kệ để giày phía dưới. Gỗ thông sáng màu, đứng vững."),
    "RF-GL-0215": (45, 5, 160, 8, "Khung gỗ thông, kính tráng bạc", "Gương soi toàn thân có chân tựa gấp gọn, đặt sát tường được. Góc khung có chỗ tróc sơn nhỏ, mặt kính sáng rõ."),
    "RF-KG-0222": (60, 30, 90, 5, "Khung thép sơn, thanh nhựa", "Kệ giày 5 tầng để được khoảng 15 đôi. Lắp ráp chắc, không rung lắc."),
    "RF-GB-0230": (20, 20, 35, 1.5, "Khung kim loại, kính tráng bạc", "Gương để bàn tròn, xoay được hai mặt. Nhỏ gọn, hợp đặt trên bàn học hay bàn trang điểm."),
    "RF-GT-0241": (40, 40, 170, 4, "Thép sơn tĩnh điện", "Cây treo đồ kim loại có nhiều móc cho áo khoác, túi xách. Chân đế bong sơn nhẹ, thân cây vẫn thẳng và chắc."),
    "RF-TN-0256": (50, 40, 105, 7, "Nhựa PP, có bánh xe", "Tủ nhựa 5 ngăn kéo có bánh xe, dễ di chuyển. Ngăn trên cùng hơi rít khi kéo."),
    "RF-HD-0262": (40, 30, 25, 1.8, "Nhựa PP trong, có nắp", "Bộ 3 hộp nhựa trong có nắp, xếp chồng được. Nhìn rõ đồ bên trong, hợp để quần áo hoặc đồ lặt vặt."),
    "RF-BH-0276": (110, 55, 140, 25, "Gỗ công nghiệp phủ melamine", "Bàn học liền giá sách phía trên, gọn cho phòng nhỏ. Hông bàn có vết bút bi mờ."),
    "RF-GH-0277": (44, 46, 82, 7, "Khung gỗ, đệm bọc nỉ", "Ghế tựa có đệm nỉ êm, đi cùng bộ bàn học. Đệm đã hơi xẹp sau thời gian dùng."),
    "RF-DB-0201": (16, 16, 45, 1, "Nhựa ABS, đèn LED 3 mức sáng", "Đèn bàn chống cận ánh sáng không nhấp nháy, chỉnh được 3 mức sáng. Bề mặt có vết dùng nhẹ."),
    "RF-BG-0250": (60, 40, 28, 4, "Mặt gỗ ép, chân sắt gấp", "Bàn gấp mini mặt gỗ, gấp gọn cất dưới gầm giường. Hợp ngồi bệt học bài hay ăn sáng."),
    "RF-GX-0236": (30, 30, 45, 2.5, "Gỗ tràm", "Ghế xếp gỗ nhỏ, gấp phẳng khi không dùng. Mặt ghế có vết dùng nhẹ."),
    "RF-TN-0219": (45, 38, 70, 5, "Nhựa PP", "Tủ nhựa 3 ngăn kéo cỡ nhỏ, đặt cạnh giường hay dưới bàn. Màu trắng, dễ lau chùi."),
    "RF-GT-0118": (110, 45, 160, 6, "Khung thép mạ, thanh treo inox", "Giá treo quần áo một thanh có kệ dưới để giày. Khung chắc, treo được nhiều áo khoác."),
    "RF-BH-0244": (80, 48, 75, 15, "Mặt gỗ công nghiệp trắng, chân kim loại", "Bàn học trắng gọn 80 cm, hợp phòng ký túc xá. Mặt bàn sạch, chân đứng vững."),
    "RF-GH-0245": (42, 45, 80, 5, "Thép sơn tĩnh điện màu đen", "Ghế kim loại đen kiểu tối giản, đi cùng bàn học trắng. Khung chắc, không cập kênh."),
    "RF-DB-0246": (15, 15, 38, 0.8, "Kim loại sơn đen", "Đèn bàn nhỏ màu đen, chụp đèn xoay được. Hợp đặt góc bàn học."),
    "RF-DB-0158": (15, 12, 40, 0.7, "Nhựa ABS, gấp gọn", "Đèn bàn gấp gọn, mang theo dễ dàng. Thân đèn nhẹ, chiếm ít chỗ trên bàn."),
    "LH-2412-02": (60, 60, 105, 11, "Lưng lưới, chân nhựa có bánh xe", "Ghế xoay văn phòng lưng lưới, chỉnh được độ cao."),
    "LH-2415-01": (90, 45, 160, 8, "Gỗ thông, thanh ngang tháo được", "Giá treo quần áo gỗ, thanh ngang tháo rời được khi chuyển nhà."),
    "LH-2415-02": (35, 25, 20, 0.8, "Nhựa PP có nắp", "Hộp nhựa có nắp để đồ lặt vặt, còn sạch và kín."),
}

# Not listed yet: code (the appointment's), appointment, type, title, seller price, status, seller photos, note
UNLISTED = [
    ("LH-2412-02", "LH-2412", "GH", "Ghế xoay văn phòng", 250_000, "refused", ["seller-lh-2412-chair"], "Gãy chân đế, ReFit không sửa nên không đăng bán"),
    ("LH-2415-01", "LH-2415", "GT", "Giá treo quần áo gỗ", 220_000, "submitted", ["seller-lh-2415-rack"], ""),
    ("LH-2415-02", "LH-2415", "HD", "Hộp đựng đồ", 90_000, "submitted", ["seller-lh-2415-boxes"], ""),
]
APPOINTMENT_NOTE = {"LH-2415": "Giá treo gỗ tháo được thanh ngang. Gọi trước 30 phút."}

# Combos: code, group, name, source, seller (seller set only), whole set only, image, items

COMBOS = [
    ("C-HT01", "hoc_tap", "Góc học tập gỗ sồi", "refit", None, False, "combo-ht01", ["RF-BH-0142", "RF-GH-0192", "RF-DB-0163", "RF-KS-0170"]),
    ("C-HT02", "hoc_tap", "Góc học tập có giá sách", "seller_set", "P-0233", True, "combo-ht02", ["RF-BH-0276", "RF-GH-0277", "RF-DB-0201"]),
    ("C-HT03", "hoc_tap", "Góc học tập tối giản", "refit", None, False, "combo-ht03", ["RF-BH-0244", "RF-GH-0245", "RF-DB-0246"]),
    ("C-SS01", "sua_soan", "Góc sửa soạn gỗ thông", "refit", None, False, "combo-ss01", ["RF-GT-0210", "RF-GL-0215", "RF-KG-0222", "RF-GB-0230"]),
]

# Orders -------------------------------------------------------------------------------------------

BUYER_ADDRESS = "Ký túc xá Mỹ Đình, Nam Từ Liêm"

ORDERS = [
    {"code": "RF2388", "buyer": "U-1088", "address": "Ngõ 12 Chùa Láng, Đống Đa", "district": "dongda", "status": "delivered", "payment": "qr",
     "lines": [("RF-GT-0118", None)], "created_at": t(11, 20, 10), "delivery": (d(11, 23), "morning"), "delivered_on": d(11, 23)},
    {"code": "RF2391", "buyer": "U-1041", "address": BUYER_ADDRESS, "district": "namtuliem", "status": "delivered", "payment": "cod",
     "lines": [("RF-DB-0158", None)], "created_at": t(11, 25, 20), "delivery": (d(11, 28), "evening"), "delivered_on": d(11, 28)},
    {"code": "RF2426", "buyer": "U-1041", "address": BUYER_ADDRESS, "district": "namtuliem", "status": "delivered", "payment": "qr",
     "lines": [("RF-GX-0236", None), ("RF-TN-0219", None)], "created_at": t(12, 10, 19), "delivery": (d(12, 12), "afternoon"), "delivered_on": d(12, 12)},
    {"code": "RF2431", "buyer": "U-1041", "address": BUYER_ADDRESS, "district": "namtuliem", "status": "picking", "payment": "cod",
     "lines": [("RF-BH-0244", "C-HT03"), ("RF-GH-0245", "C-HT03"), ("RF-DB-0246", "C-HT03")], "created_at": t(12, 13, 8, 40), "delivery": (d(12, 15), "afternoon")},
]

# Payouts: code, listing, status, paid at

PAYOUTS = [
    ("PT-1207", "RF-GT-0118", "paid", t(12, 1, 10)),
    ("PT-1208", "RF-DB-0158", "cancelled", None),
    ("PT-1209", "RF-GX-0236", "held", None),
    ("PT-1210", "RF-TN-0219", "held", None),
]

# Returns ------------------------------------------------------------------------------------------

RETURNS = [
    {"code": "DT-1046", "order": "RF2391", "listing": "RF-DB-0158", "issues": ["den_dien"], "description": "Đèn không sáng dù đã thay ổ cắm và bấm công tắc nhiều lần.",
     "photos": ["return-dt-1046"], "status": "refunded", "preferred": "refund", "resolution": "refund", "created_at": t(12, 2, 9), "decided_at": t(12, 3, 10), "completed_at": t(12, 3, 16)},
    {"code": "DT-1052", "order": "RF2426", "listing": "RF-TN-0219", "issues": ["ngan_keo"], "description": "Ngăn kéo kẹt ray, không kéo ra được.",
     "photos": ["return-dt-1052"], "status": "new", "preferred": "swap", "created_at": t(12, 13, 8, 15)},
]

# The next codes the designs show: RF-GT-0280 for the first LH-2415 item.
NEXT_LISTING_SERIAL = 279
