from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://refit:refit@127.0.0.1:5435/refit"
    session_days: int = 30
    seed_on_startup: bool = True
    # Shown on the order confirmation for QR transfers: the demo account printed in the Cart design.
    transfer_bank: str = "Vietcombank · Chi nhánh Cầu Giấy"
    transfer_account_no: str = "1028 777 2026"
    transfer_account_name: str = "CONG TY TNHH PRE-LOVED REFIT"


settings = Settings()
