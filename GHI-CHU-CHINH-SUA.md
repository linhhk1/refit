# Ghi chú chỉnh sửa web ReFit

- Trang cần sửa: https://refit-ftu.ai.studio/
- Ngày ghi: 23/12/2026
- Mã nguồn đối chiếu: https://github.com/linhhk1/refit, commit `428cb19`

Mỗi mục ghi: web đang thế nào, đổi thành gì, sửa ở đâu. Đường dẫn bắt đầu bằng `fe/` là `frontend/src/`, `be/` là `backend/app/`.

## Trước khi bắt đầu

- Chạy `git pull` để có bản mới nhất trước khi sửa.
- Câu chữ trên trang đang chạy gần như trùng GitHub, chỉ lệch tên một kiểm định viên (Nguyễn Thị Bảo Thư) và phần mô tả trang. Hai chỗ này có vẻ được sửa thẳng trên AI Studio. Chép chúng về GitHub trước, nếu không lần đưa bản mới lên sẽ mất.
- Cấu trúc dữ liệu sẽ đổi mà dự án không có migration, nên phải tạo lại dữ liệu mẫu.

---

## 1. Đổi trả trong 24 giờ

**Đang có:** đổi trả 7 ngày với lỗi ẩn. ReFit giữ tiền 7 ngày rồi mới trả người bán.

**Đổi thành:**
- Người mua gửi yêu cầu đổi trả trong vòng 24 giờ từ lúc nhận hàng.
- Điều kiện giữ nguyên: chỉ áp dụng với lỗi ẩn, không áp dụng với lỗi đã ghi trên tem.
- ReFit giữ tiền đến hết 24 giờ này, sau đó mới chuyển cho người bán.
- Lưu cả giờ giao hàng. Hiện web chỉ lưu ngày, nên không tính được 24 giờ.
- Các thanh tiến độ 7 ô đổi thành đếm ngược theo giờ, ví dụ "Còn 18 giờ để gửi yêu cầu đổi trả".
- Web đang có câu "chuyển khoản trong 24 giờ sau khi hết hạn đổi trả". Viết rõ thành hai mốc để không lẫn: "24 giờ đổi trả" và "chuyển tiền trong 24 giờ tiếp theo".

**Sửa ở:** `be/pricing.py` (`RETURN_DAYS`, `return_until`, `payout_on`), `be/returns.py`, `be/orders.py`, `be/market.py` (`delivered_on`). Chữ "7 ngày" nằm ở hầu hết các trang: Trang chủ, Combo, Món lẻ, chi tiết món, Giỏ hàng, Tài khoản, Tem QR, Chính sách, Đăng nhập, Người bán, Chi trả, Quản trị, chân trang.

## 2. Nhận combo và món lẻ, ReFit không tự gom combo

**Đang có:** hai loại combo là "Nguyên bộ từ 1 người bán" và "ReFit ghép" từ nhiều người bán.

**Đổi thành:**
- Chỉ còn combo do **một người bán** đăng trọn bộ. Món lẻ vẫn bán bình thường.
- Bỏ chức năng "Ghép combo mới" ở trang Quản trị.
- Bỏ nhãn "ReFit ghép", bộ lọc nguồn combo, phần đổi hoặc bỏ món trong combo và mục "Cách ReFit ghép combo".
- Bỏ câu hỏi thường gặp "Combo ReFit ghép và Nguyên bộ từ 1 người bán khác nhau thế nào?".

**Sửa ở:** `be/admin.py` (`create_combo`), `be/market.py` (`ComboSource`), `be/cart.py` (`check_chosen`), `fe/pages/admin/ComboSection.tsx`, `fe/pages/Catalog.tsx`, `fe/pages/catalog/data.ts`, `fe/pages/detail/ComboPage.tsx`, `fe/pages/detail/ItemPage.tsx`, `fe/pages/Home.tsx`, `fe/pages/About.tsx`, `fe/pages/Cart.tsx`, `fe/pages/Sell.tsx`, `fe/pages/AdminUsers.tsx`.

## 3. Hai nhóm combo, giá 650.000–1.000.000 ₫

Giá tùy tình trạng và chất lượng sản phẩm. Mỗi nhóm có nhiều combo khác nhau.

| Nhóm | Món bắt buộc |
|---|---|
| **Combo góc học tập** | Bàn học cỡ nhỏ hoặc vừa (hoặc bàn gấp gọn chân sắt mặt gỗ) + ghế ngồi (ghế xoay văn phòng đã qua sử dụng hoặc ghế xếp) + kệ sách mini |
| **Combo góc thay đồ** | Kệ treo quần áo chữ A bằng inox, gỗ hoặc sắt sơn tĩnh điện + gương đứng + tủ giày cỡ nhỏ |

**Khác với web hiện tại:**
- "Combo góc sửa soạn" đổi tên thành "Combo góc thay đồ".
- Kệ sách và tủ giày hiện là món phụ, giờ thành món bắt buộc.
- Bàn gấp đang ở nhóm "Đồ nhỏ gọn", ghế xếp đang ở nhóm sửa soạn. Chuyển cả hai sang nhóm góc học tập.
- Đèn bàn và gương để bàn không còn trong combo, chỉ bán lẻ.
- Bộ lọc giá combo hiện là dưới 1.200.000, 1.200.000–1.500.000 và trên 1.500.000 ₫. Đổi thành 650.000–800.000 và 800.000–1.000.000 ₫.
- Khi người bán đăng cả bộ, web kiểm tra đủ 3 món và tổng giá trong khoảng 650.000–1.000.000 ₫. Ngoài khoảng này thì báo người bán chỉnh giá hoặc đăng thành món lẻ.
- Khoảng giá này tính trên tổng giá đăng (đã cộng 5%) lúc chưa Sale, chưa gồm phí giao. Combo đang Sale còn dưới 650.000 ₫ vẫn hợp lệ.

**Sửa ở:** `be/items.py` (`TYPES`, `GROUP_NAMES`, `combo_ok`), `be/seller.py`, `fe/pages/Sell.tsx`, `fe/pages/Catalog.tsx` (`BUDGETS`), `fe/pages/Home.tsx`, `fe/pages/About.tsx`.

## 4. Chỉ nhận hàng từ 100.000 ₫, phí 20% và 25%

Đã chốt: 20% và 25% là **tổng phần ReFit thu, đã gồm 5% phí sàn**.

| Giá người bán đặt | Trừ của người bán | Cộng vào giá người mua | Tổng ReFit thu |
|---|---|---|---|
| Dưới 100.000 ₫ | Không nhận | | |
| Từ 100.000 đến 200.000 ₫ | 15% | 5% | **20%** |
| Trên 200.000 ₫ | 20% | 5% | **25%** |

Web hiện tại đã tính đúng như vậy. **Chỉ cần đổi mức giá thấp nhất từ 50.000 lên 100.000 ₫**, tính cho từng món, kể cả món trong combo.

| Người bán đặt | Người mua trả | Người bán nhận | ReFit nhận |
|---|---|---|---|
| 100.000 | 105.000 | 85.000 | 20.000 |
| 200.000 | 210.000 | 170.000 | 40.000 |
| 600.000 | 630.000 | 480.000 | 150.000 |

**Sửa ở:** `be/market.py` (`MIN_SELLER_PRICE`), `fe/pages/sell/estimate.ts`, dòng "từ 50.000 ₫ trở lên" ở máy tính trên trang Chính sách.

## 5. Cam kết bán trong 14 ngày

**Đang có:** từ ngày 15 hoa hồng giảm 30%, sau ngày 21 gợi ý giảm giá, tin vẫn đăng tiếp.

**Đổi thành:**

### Còn 3 ngày (ngày 12, 13, 14): Sale 10%
- Tin tự gắn tag **Sale −10%** ở thẻ sản phẩm và trang chi tiết. Hiện giá cũ gạch ngang cạnh giá mới.
- **ReFit chịu toàn bộ khoản giảm**, trừ vào phần 20% hoặc 25% của mình. Người bán vẫn nhận đủ như ban đầu.
- 10% tính trên giá đăng. Phí của ReFit vẫn tính theo giá gốc rồi mới trừ khoản giảm.

| Người bán đặt | Giá đăng | Giảm | Người mua trả | Người bán nhận | ReFit còn lại |
|---|---|---|---|---|---|
| 100.000 | 105.000 | 11.000 | 94.000 | 85.000 | 9.000 |
| 200.000 | 210.000 | 21.000 | 189.000 | 170.000 | 19.000 |
| 600.000 | 630.000 | 63.000 | 567.000 | 480.000 | 87.000 |

- Cột "ReFit còn lại" chưa trừ mã giảm phí giao ở mục 7.
- Combo Sale thì giảm 10% cho từng món rồi cộng lại.
- Sale giảm giá món, mã giảm phí giao giảm phí giao. Đây là hai khoản riêng, ngày 12–14 người mua được cả hai. Riêng mã của combo hạ từ 10% xuống 5%, xem mục 7.
- Giá được giữ theo lúc người mua đặt đơn.

### Hết ngày 14 chưa bán được: gỡ tin
- Gỡ tin vĩnh viễn khỏi website, trả người bán khoản hỗ trợ giữ đồ (bên dưới) và báo cho họ biết.
- Tin đã gỡ không mở lại được và không còn hiện ở trang người mua. Quản trị vẫn xem được trong lịch sử.
- Combo dùng chung một đồng hồ 14 ngày, hết hạn thì gỡ cả bộ.
- Món đang có đơn chờ thanh toán thì chưa gỡ. Nếu đơn bị hủy sau ngày 14 thì gỡ luôn.
- Quét tem QR của món đã gỡ thì hiện "Tin đã hết hạn", không hiện nút mua.

### Hỗ trợ giữ đồ cho người bán

ReFit trả khi món hết 14 ngày mà chưa bán được. Trên web gọi là **"hỗ trợ giữ đồ"**, không gọi là "hoàn tiền" (ReFit chưa thu gì của người bán) hay "phí lưu kho" (đồ vẫn ở nhà họ).

| Loại | Mức trả |
|---|---|
| Món nhỏ: kệ sách mini, ghế xếp, tủ giày, đèn, hộp | 10.000 ₫ |
| Món vừa: bàn, ghế xoay, kệ treo, gương đứng | 25.000 ₫ |
| Combo | 50.000 ₫ cả bộ, không cộng thêm theo từng món |

**Chỉ trả khi đủ cả ba điều kiện:**
1. Món đã qua kiểm định và giá người bán đặt không cao hơn mức ReFit gợi ý lúc kiểm định. Đặt cao hơn vẫn đăng được, nhưng không có hỗ trợ.
2. Người bán để tin đủ 14 ngày, không tự rút và không từ chối giao khi có đơn.
3. Mỗi món chỉ được nhận một lần, kể cả khi đăng lại.

**Cần thêm trên web:**
- Bước kiểm định: ô "Giá ReFit gợi ý". Người bán đặt giá cao hơn thì hiện: "Giá này cao hơn mức ReFit gợi ý, nên món sẽ không có hỗ trợ giữ đồ."
- Quản trị: danh sách "Cần trả hỗ trợ" gồm người bán, món, số tiền và nút "Đã trả".
- Trang tiền nhận của người bán: dòng "Hỗ trợ giữ đồ", tách khỏi tiền bán hàng.
- Câu hiện cho người bán: "Sau 14 ngày chưa bán được, ReFit gỡ tin và gửi bạn khoản hỗ trợ giữ đồ từ 10.000 đến 50.000 ₫, theo loại món."

### Bỏ
- Toàn bộ phần giảm 30% hoa hồng từ ngày 15 và gợi ý giảm giá sau ngày 21.

**Sửa ở:** `be/pricing.py` (`REDUCED_PCT`, `SUGGEST_CUT_AFTER`, `sale_terms`, thêm giá Sale), `be/market.py` (thêm trạng thái tin hết hạn), `be/listings.py`, `be/cart.py`, `be/orders.py`, `be/admin.py` (`listings_late`), `fe/lib/fee.ts`, `fe/pages/admin/ListingsTab.tsx`, `fe/pages/Partner.tsx`, `fe/pages/Payout.tsx`, `fe/pages/Quote.tsx`, `fe/pages/Home.tsx`, `fe/pages/Items.tsx`, `fe/pages/Catalog.tsx`, `fe/pages/detail/`, `fe/pages/About.tsx`, `fe/pages/Auth.tsx`.

## 6. Phân loại Tem A, B, C

**Đang có:** hạng tính theo số lỗi. Không lỗi là A, 1–2 lỗi là B, từ 3 lỗi là C.

**Đổi thành:** xếp theo phần trăm chất lượng. **Dưới 70% thì từ chối đăng.** Món có tiêu chí không đạt về kết cấu, mối mọt hoặc an toàn vẫn bị từ chối như hiện nay.

| Tem | Mức | Nội dung hiện trên web |
|---|---|---|
| **Tem A – Như mới** | Từ 85% | Sản phẩm gần như nguyên vẹn, chắc chắn và đầy đủ phụ kiện đi kèm. Ngoại hình rất đẹp, bề mặt chất liệu (gỗ, inox, sắt sơn tĩnh điện, gương, đệm) gần như không trầy xước, không ố mờ hay cong vênh, giữ nguyên kích thước chuẩn và vận hành hoàn hảo. |
| **Tem B – Rất tốt** | Từ 75% đến dưới 85% | Sản phẩm vẫn đảm bảo kết cấu vững chắc, kích thước ổn định và đầy đủ công năng. Có dấu hiệu sử dụng nhẹ tùy theo chất liệu (ví dụ: xước dăm nhỏ trên khung sắt/inox, vết cấn nhẹ ở mép gỗ hoặc sờn rất nhẹ ở đệm ghế) nhưng khó nhận thấy và không ảnh hưởng đến thẩm mỹ chung. |
| **Tem C – Khá tốt** | Từ 70% đến dưới 75% | Sản phẩm có vết hao mòn rõ hơn theo thời gian sử dụng (bạc màu nhẹ trên chất liệu, trầy xước bề mặt dễ thấy hơn) hoặc thiếu một vài phụ kiện phụ không quan trọng, song khung sườn vẫn chắc chắn, sử dụng ổn định và có mức giá tiết kiệm nhất trong nhóm sản phẩm cùng loại và cùng kích thước. |

- Kiểm định viên kiểm đủ 10 tiêu chí rồi nhập % chất lượng. Màn hình kiểm định thêm ô này, web tự ra Tem A, B, C hoặc từ chối.
- Đổi chữ "Hạng A/B/C" thành "Tem A/B/C" ở mọi trang.

**Sửa ở:** `be/pricing.py` (`inspection_grade`), `be/admin.py`, `fe/pages/AdminQC.tsx`, `fe/pages/admin/qcGrade.ts`, `fe/lib/status.ts`, `fe/components/GradeStamp.tsx`, và phần mô tả hạng ở Trang chủ, Món lẻ, Combo, Tem QR, Chính sách, Đăng nhập.

## 7. Vận chuyển: người mua trả, theo giá Ahamove

**Bỏ:** miễn phí giao cho combo và cho đơn từ 500.000 ₫, kể cả nhãn "Miễn phí giao", thanh tiến độ "Mua thêm… để được miễn phí giao" và dòng "ReFit trả phí giao" ở trang Quản trị.

**Đổi:** mọi chữ "giá tham khảo Be" thành "giá tham khảo Ahamove". Bỏ mức phụ phí 15.000 ₫ mỗi món cồng kềnh.

**Giá xe máy Siêu Tốc tại Hà Nội** ([bảng giá](https://ahamove.com/dich-vu-va-bang-gia-ahamove), xem ngày 23/12/2026):
- 2 km đầu: 15.709 ₫
- 2–3 km: 19.636 ₫
- Từ km thứ 3: thêm 5.400 ₫/km

**Phụ phí cồng kềnh, tính theo chuyến** ([bảng cồng kềnh](https://ahamove.com/giao-hang-cong-kenh)):

| Cỡ tối đa (cm) | Đến 30 kg | 31–40 kg | 41–60 kg | 61–80 kg |
|---|---|---|---|---|
| S 25×32×12, M 50×40×50 | 0 | 10.000 | 20.000 | 40.000 |
| L 60×50×60 | 10.000 | 10.000 | 20.000 | 40.000 |
| XL 70×60×70 | 20.000 | 20.000 | 20.000 | 40.000 |
| 2XL 90×70×90 | 40.000 | 40.000 | 40.000 | 40.000 |
| Lớn hơn 2XL hoặc trên 80 kg | Không nhận xe máy | | | |

Hai trang của Ahamove lệch nhau: trang bảng giá ghi phụ phí 10.000–30.000 ₫, trang cồng kềnh ghi đến 40.000 ₫. Ở đây dùng trang cồng kềnh vì có chi tiết từng cỡ. Nên thử đặt một đơn trên app để kiểm lại.

**Lưu ý: nhiều món không đi được xe máy.** Theo số đo đang lưu, 9 trong 16 món lẻ đang bán dài hơn cỡ 2XL, gồm bàn 100–120 cm, kệ sách, giá treo và gương đứng. Các món này phải tính xe tải, trừ khi tháo gọn được:
- **Tiết Kiệm 6H, 100 kg** (hàng tối đa 1×1,5×1 m, chạy 8:00–16:00): 2 km đầu 68.727 ₫, km 2–10 thêm 9.573 ₫/km, từ km 10 thêm 6.063 ₫/km.
- **Tiêu Chuẩn 750 kg** (hàng tối đa 2×1,4×1,3 m, chạy 8:00–19:00), cho gương hoặc giá treo cao trên 150 cm: 2 km đầu 118.923 ₫, km 2–10 thêm 11.684 ₫/km, km 10–20 thêm 9.806 ₫/km.

**Phí giao tính thử (đã làm tròn, chưa gồm bốc xếp):**

| Quãng đường | Xe máy, đồ nhỏ | Xe máy, cỡ 2XL | Xe tải 100 kg | Xe tải 750 kg |
|---|---|---|---|---|
| 3 km | 20.000 | 60.000 | 78.000 | 131.000 |
| 5 km | 30.000 | 70.000 | 97.000 | 154.000 |
| 9 km | 52.000 | 92.000 | 136.000 | 201.000 |
| 12 km | 68.000 | 108.000 | 157.000 | 232.000 |

**Cách chọn xe:** lấy món lớn nhất và tổng cân nặng trong chuyến. Combo có 3 món nội thất nên luôn tính xe tải. Món quá cỡ xe máy tính theo giá xe tải nhỏ của Ahamove, người mua trả. Mỗi người bán vẫn là một chuyến như hiện nay.

Hiện phí giao ngay ở trang chi tiết combo, đừng để đến bước thanh toán mới thấy. Combo 650.000 ₫ giao 9 km tốn thêm khoảng 136.000–201.000 ₫, tức 21–31% giá combo, chưa trừ mã giảm bên dưới.

### Mã giảm phí giao (thay cho miễn ship)

| Trường hợp | Mức giảm | Tính trên |
|---|---|---|
| Mua combo, ngày 1–11 | **10%** | Giá combo |
| Mua combo, ngày 12–14 (đang Sale) | **5%** | Giá combo sau Sale |
| Mua món lẻ, tổng từ 500.000 ₫ | **5%** | Tổng giá các món lẻ, món đang Sale tính theo giá sau Sale |
| Mua món lẻ, tổng dưới 500.000 ₫ | Không có mã | |

- **ReFit chịu khoản giảm**, trừ vào phần 20% hoặc 25% của mình. Người bán vẫn nhận đủ.
- Web tự áp mã, người mua không phải nhập. Dòng này nằm ngay dưới phí giao trong giỏ hàng, tên là **"Giảm phí giao"**.
- Mỗi đơn chỉ dùng một mã. Đơn có cả combo và món lẻ thì web tự lấy mã giảm được nhiều hơn.
- Món lẻ đang Sale vẫn được mã 5%, mốc 500.000 ₫ tính theo giá sau Sale.
- Giảm tối đa bằng phí giao, làm tròn đến 1.000 ₫.
- Mức mã được giữ theo lúc người mua đặt đơn, giống giá Sale.
- Lý do hạ còn 5% khi Sale: cộng cả hai khoản 10% thì combo 840.000 ₫ chỉ còn cho ReFit 20.000 ₫. Hạ còn 5% thì còn 58.000 ₫, chưa trừ công kiểm định.
- Trả hàng vì lỗi ẩn thì hoàn đúng số tiền người mua đã trả, tức là phí giao sau khi giảm.

Ví dụ combo 840.000 ₫ giao 9 km bằng xe tải 100 kg: phí giao 136.000 ₫, giảm 84.000 ₫, người mua trả phí giao còn 52.000 ₫. Cùng combo đó ở ngày 12–14: giá còn 756.000 ₫, giảm phí giao 38.000 ₫, người mua trả phí giao còn 98.000 ₫.

**Câu hiện cho người mua:**
- Trang combo, ngày 1–11: "Giảm phí giao 10% giá combo"
- Trang combo, ngày 12–14: "Giảm phí giao 5% giá combo sau Sale"
- Giỏ món lẻ chưa đủ mốc: "Mua thêm 120.000 ₫ món lẻ để được giảm phí giao 5% giá trị đơn"

### Đề xuất thêm để giảm phí giao, chưa chốt

Mã giảm không đủ cho món lẻ cồng kềnh giá thấp. Ví dụ cây treo đồ 168.000 ₫ giao 3 km đã tốn 131.000 ₫.
- Thêm ô "Kích thước khi tháo gọn" lúc kiểm định. Món gói được trong 90×70×90 cm thì đi xe máy, giao 3 km khoảng 60.000 ₫.
- Ưu tiên hiện món cùng quận với người mua, kèm phí giao trên thẻ sản phẩm.
- Cân nhắc không nhận món cồng kềnh giá thấp mà không tháo được.

**Sửa ở:** `be/pricing.py` (`BE_*`, `BULKY_*`, `trip_fee`, `delivery_free`, `FREE_DELIVERY_FROM`), `be/cart.py`, `be/orders.py`, `be/market.py` (lưu số tiền giảm phí giao), `fe/lib/size.ts`, `fe/pages/cart/ship.tsx`, `fe/pages/Cart.tsx`, `fe/pages/Items.tsx`, `fe/pages/Catalog.tsx`, `fe/pages/detail/`, `fe/pages/Home.tsx`, `fe/pages/About.tsx`, `fe/pages/Auth.tsx`, `fe/pages/Passport.tsx`, `fe/pages/Account.tsx`, `fe/pages/admin/`.

## 8. Thanh toán trước bằng mã QR

**Đang có:** chọn ngày giao và 1 trong 3 khung giờ, chọn QR hoặc COD, mã QR chỉ hiện sau khi đặt đơn. Quản trị bấm "Xác nhận đơn" mà không cần biết tiền đã vào chưa.

**Đổi thành:** mua món lẻ hay combo đều thanh toán trước, bỏ COD. Đơn đi theo thứ tự:

**Chờ thanh toán → Đang lấy hàng → Đang giao → Đã giao → Hoàn tất**

### 8.1. Người mua: màn hình thanh toán

**Thời gian muốn nhận hàng**, thay cho phần chọn ngày và khung giờ:
- Trong vòng 12 tiếng
- Trong vòng 1 đến 2 ngày
- Khác
- Ô **Ghi chú** luôn hiện. Chọn "Khác" thì bắt buộc ghi thời gian mong muốn vào đây.

**Khối thanh toán** gồm mã QR và các dòng sau, mỗi dòng có nút sao chép:

| Dòng | Nội dung |
|---|---|
| Chủ tài khoản | Hoang Khanh Linh |
| Ngân hàng | Vietcombank |
| Số tài khoản | 1835264565 |
| Số tiền | Tổng cộng, gồm phí giao đã trừ mã giảm |
| Nội dung chuyển khoản | Mã combo, ví dụ `CHT02`. Mua món lẻ thì là mã món, ví dụ `RFGH0192` |

**Cảnh báo**, đặt ngay dưới nội dung chuyển khoản, dùng khung màu đỏ như các lỗi hiện có:

> **Giữ đúng nội dung chuyển khoản**
> Nếu ghi sai hoặc bỏ trống, ReFit không xác định được đơn của bạn và không chịu trách nhiệm với khoản tiền này. Lỡ chuyển sai, gọi ngay 0243 777 2026.

**Nút chính:** "Tôi đã chuyển khoản"

**Sau khi bấm:**

> **Đang chờ ReFit xác nhận thanh toán**
> ReFit đang đối chiếu khoản chuyển của bạn. Khi nhận được tiền, ReFit sẽ xác nhận đơn cùng thời gian và địa chỉ giao hàng.

**Khi Quản trị xác nhận:** trang Tài khoản và trang đơn hiện nhãn "Đã thanh toán", kèm thời gian và địa chỉ giao đã chốt.

### 8.2. Quản trị: danh sách chờ thanh toán

Tab Đơn hàng thêm nhóm **"Chờ thanh toán"** ở trên cùng, trước nhóm "Cần chuyển bước". Đơn người mua đã báo chuyển xếp lên đầu.

| Nhãn trên thẻ đơn | Khi nào |
|---|---|
| Chưa chuyển khoản · còn 24 phút | Người mua chưa bấm nút |
| Người mua báo đã chuyển · 14:32 | Người mua đã bấm "Tôi đã chuyển khoản" |
| Đã thanh toán thành công · 14:40 | Quản trị đã xác nhận nhận tiền |

Thẻ đơn hiện thêm:
- **Đối chiếu khoản tiền:** số tiền cần nhận, nội dung chuyển khoản, giờ người mua báo.
- **Giao hàng:** thời gian mong muốn, ghi chú, địa chỉ nhận.
- **Chốt lịch giao:** ngày, khung giờ, địa chỉ (sửa được) và nhân viên Giao vận.

Các nút:

| Nút | Kết quả |
|---|---|
| **Đã nhận tiền, xác nhận đơn** (nút chính) | Hỏi lại một lần: "Bạn đã thấy 617.000 ₫ với nội dung RFBH0142 trong tài khoản Vietcombank?". Đồng ý thì đơn chuyển sang Đang lấy hàng, người mua thấy lịch giao đã chốt. |
| **Chưa thấy tiền** (nút phụ) | Người mua thấy: "ReFit chưa nhận được khoản chuyển của bạn. Kiểm tra lại giao dịch hoặc gọi 0243 777 2026." |
| **Hủy đơn** | Như hiện nay, bắt buộc nhập lý do. Đơn đã nhận tiền thì hiện thêm việc "Cần hoàn tiền". |

Nút "Xác nhận đơn" hiện tại bỏ đi, vì xác nhận tiền cũng là xác nhận đơn.

### 8.3. Quản trị: bảng chia tiền

Hiện cho từng món và cả đơn. Phí giao và mã giảm chỉ hiện ở dòng cả đơn. Ba ví dụ:
- **Món lẻ đang Sale:** người bán đặt 600.000 ₫, giao 3 km bằng xe tải 100 kg.
- **Combo, ngày 1–11:** người bán đặt 400.000 + 200.000 + 200.000 ₫, giao 9 km bằng xe tải 100 kg.
- **Combo đang Sale:** cùng combo và phí giao đó, mua ở ngày 12–14.

| Dòng | Món lẻ đang Sale | Combo, ngày 1–11 | Combo đang Sale | Cách tính |
|---|---|---|---|---|
| Giá đăng | 630.000 | 840.000 | 840.000 | Giá người bán đặt + 5% |
| Giảm Sale (ReFit chịu) | −63.000 | | −84.000 | 10% giá đăng, chỉ hiện khi có Sale |
| **Giá bán** | **567.000** | **840.000** | **756.000** | Tiền món đồ |
| **Người bán nhận** | **480.000** | **660.000** | **660.000** | Giá người bán đặt − hoa hồng |
| Giảm phí giao (ReFit chịu) | −28.000 | −84.000 | −38.000 | Theo mục 7, chỉ hiện khi có mã |
| **ReFit nhận** | **59.000** | **96.000** | **58.000** | Giá bán − người bán nhận − giảm phí giao |
| Phí giao trả Ahamove | 78.000 | 136.000 | 136.000 | Không tính vào doanh thu |
| **Tổng tiền về tài khoản** | **617.000** | **892.000** | **854.000** | Giá bán + phí giao − giảm phí giao |

Người bán nhận + ReFit nhận + phí giao trả Ahamove phải luôn bằng tổng tiền về tài khoản.

### 8.4. Cần làm để chạy được

- Mã QR hiện tại chỉ chứa chữ ngăn bằng dấu `|`, không phải mã chuyển khoản. Tạo lại theo chuẩn VietQR (mã Vietcombank: 970436), có sẵn số tiền và nội dung.
- Bỏ dấu gạch ngang trong nội dung chuyển khoản, vì có thể có app ngân hàng không nhận ký tự này.
- **Đề xuất thêm mã đơn sau mã combo**, ví dụ `CHT02 RF2440`. Chỉ có mã combo thì dễ nhầm khi một người đặt rồi bỏ, người khác đặt lại đúng combo đó. Giỏ có nhiều món cũng cần mã đơn để nhận ra.
- Tạo đơn và giữ món trước khi hiện QR. Người mua chưa bấm "Tôi đã chuyển khoản" sau 30 phút thì tự hủy đơn và mở bán lại. Đã bấm thì không tự hủy, chờ Quản trị. Con số 30 phút là đề xuất.

**Sửa ở:** `be/config.py` (tài khoản nhận), `be/orders.py` (`CheckoutIn`, `Transfer`, `OrderOut`, `act`), `be/market.py` (`PaymentMethod`, `ORDER_FLOW`, `delivery_date`, `delivery_slot`), `fe/pages/Cart.tsx`, `fe/components/QrCode.tsx`, `fe/pages/admin/OrdersTab.tsx`, `fe/pages/Admin.tsx`, `fe/pages/Account.tsx`, `fe/lib/status.ts`, và phần nói về COD ở Chính sách, Món lẻ, Trang chủ.

---

## Dữ liệu mẫu phải thay

- **Cả 3 combo đang bán đều không còn hợp lệ:**

| Combo | Giá | Lý do |
|---|---|---|
| C-HT01 Góc học tập gỗ sồi | 1.344.000 ₫ | ReFit ghép từ 3 người bán, vượt 1.000.000 ₫ |
| C-HT02 Góc học tập có giá sách | 1.176.000 ₫ | Vượt 1.000.000 ₫, có đèn thay vì kệ sách mini |
| C-SS01 Góc sửa soạn gỗ thông | 1.029.000 ₫ | ReFit ghép từ 2 người bán, vượt 1.000.000 ₫ |

- Tạo combo mới cho cả hai nhóm, mỗi combo của một người bán, có ảnh. Nên có ít nhất 3 combo mỗi nhóm.
- Kệ sách `RF-KS-0170` đang ở ngày 16, theo quy tắc mới phải bị gỡ. Món này đang làm mẫu tem ở Trang chủ và trang Chính sách, cần thay món khác.
- Thêm ít nhất một món ở ngày 12–14 để thấy tag Sale.
- Hộp đựng đồ `LH-2415-02` giá 90.000 ₫, nâng lên từ 100.000 ₫.
- Hai đơn mẫu trả COD (`RF2391`, `RF2431`) đổi sang đã thanh toán QR.
- Yêu cầu đổi trả `DT-1046` gửi sau khi giao 4 ngày, chỉnh lại cho nằm trong 24 giờ.
- Thêm % chất lượng cho mọi món, khớp với Tem A/B/C.

## Kiểm tra sau khi sửa

- [ ] Tìm toàn trang không còn: "7 ngày" (đổi trả), "ReFit ghép", "Miễn phí giao", "500.000 ₫" (miễn ship), "giá tham khảo Be", "COD", "giảm 30%", "Góc sửa soạn".
- [ ] Đăng món 99.000 ₫ bị từ chối, 100.000 ₫ được nhận.
- [ ] Người bán đặt 200.000 ₫: người mua trả 210.000, người bán nhận 170.000, ReFit nhận 40.000.
- [ ] Combo 649.000 ₫ và 1.001.000 ₫ bị chặn, 650.000 ₫ và 1.000.000 ₫ được đăng.
- [ ] Chấm 85% ra Tem A, 84% ra Tem B, 74% ra Tem C, 69% bị từ chối.
- [ ] Món 630.000 ₫ ở ngày 11 chưa có tag. Sang ngày 12 có tag Sale, giá còn 567.000 ₫, người bán vẫn nhận 480.000 ₫.
- [ ] Sang ngày 15 món không còn trên web.
- [ ] Hết hạn, đủ điều kiện: kệ sách mini được 10.000 ₫, bàn 25.000 ₫, combo 50.000 ₫ cả bộ.
- [ ] Không có hỗ trợ khi: giá cao hơn mức ReFit gợi ý, người bán tự rút tin, người bán từ chối giao, hoặc món đã nhận hỗ trợ một lần.
- [ ] Combo 840.000 ₫ ở ngày 1–11 được giảm phí giao 84.000 ₫. Phí giao chỉ 78.000 ₫ thì giảm đúng 78.000 ₫.
- [ ] Đơn có combo 840.000 ₫ (ngày 1–11) và món lẻ 500.000 ₫: chỉ giảm phí giao một lần, 84.000 ₫, không cộng thêm 25.000 ₫. Phí giao thấp hơn thì giảm bằng phí giao.
- [ ] Combo giá đăng 650.000 ₫ sang ngày 12 còn 585.000 ₫ vẫn được bán.
- [ ] Món lẻ tổng 499.000 ₫ không có mã, 500.000 ₫ được giảm 25.000 ₫.
- [ ] Combo 840.000 ₫ sang ngày 12: giá còn 756.000 ₫, giảm phí giao 38.000 ₫ (5%, không phải 10%), người bán vẫn nhận 660.000 ₫, ReFit nhận 58.000 ₫.
- [ ] Quét mã QR bằng app ngân hàng thật: hiện đúng tên, số tài khoản, số tiền và nội dung.
- [ ] Bấm "Tôi đã chuyển khoản": đơn ở Quản trị đổi nhãn nhưng chưa thành đã thanh toán.
- [ ] Quản trị bấm "Đã nhận tiền, xác nhận đơn": người mua thấy "Đã thanh toán" cùng lịch và địa chỉ giao.
- [ ] Thẻ đơn hiện đủ thời gian mong muốn, ghi chú, giá bán, người bán nhận và ReFit nhận. Ba khoản người bán, ReFit và Ahamove cộng lại bằng tổng tiền về tài khoản.
- [ ] Gửi đổi trả ở giờ thứ 23 được nhận, giờ thứ 25 bị từ chối.
