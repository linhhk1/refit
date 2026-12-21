import { Link, useLocation, useParams } from "react-router";
import { ApiError } from "../api/client";
import { StoreLayout } from "../components/StoreLayout";
import { useErrorToast } from "../components/Toast";
import { useCombo, useListing } from "./catalog/data";
import { ComboPage } from "./detail/ComboPage";
import { ItemPage } from "./detail/ItemPage";
import "./Detail.css";

/** One page for /combos/:code and /items/:code; the path says which. */
export default function Detail() {
  const { code } = useParams();
  const isItem = useLocation().pathname.startsWith("/items/");
  const combo = useCombo(isItem ? undefined : code);
  const listing = useListing(isItem ? code : undefined);
  const query = isItem ? listing : combo;
  const missing = query.error instanceof ApiError && query.error.status === 404;
  useErrorToast(missing ? null : query.error);
  const title = (isItem ? listing.data?.title : combo.data?.name) ?? (isItem ? "Món lẻ" : "Combo");

  return (
    <StoreLayout page="detail" title={`${code ? `${code} ` : ""}${title} | Pre-loved ReFit`}>
      <main id="noi-dung">
        {isItem && listing.data && <ItemPage listing={listing.data} />}
        {!isItem && combo.data && <ComboPage combo={combo.data} />}
        {missing && (
          <div className="wrap" style={{ padding: "72px 24px" }}>
            <div style={{ border: "1.5px dashed #C3CEDF", borderRadius: "16px", padding: "48px 24px", textAlign: "center", background: "#FFFFFF", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
              <h1 style={{ margin: "0", fontSize: "24px", fontWeight: "800" }}>Không tìm thấy {isItem ? "món" : "combo"} {code}</h1>
              <p style={{ margin: "0", maxWidth: "480px", color: "#4F5973" }}>Mã này không có trên sàn hoặc đã ngừng bán. Bạn xem các {isItem ? "món lẻ" : "combo"} đang bán nhé.</p>
              <Link className="btn btn-ink" to={isItem ? "/items" : "/combos"}>{isItem ? "Xem Món lẻ" : "Xem Combo"}</Link>
            </div>
          </div>
        )}
      </main>
    </StoreLayout>
  );
}
