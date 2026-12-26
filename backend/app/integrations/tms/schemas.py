from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class TMSCustomer(BaseModel):
    model_config = ConfigDict(extra="allow")
    name: str | None = None
    phone: str | None = None
    preferred_language: str | None = None


class TMSAddress(BaseModel):
    model_config = ConfigDict(extra="allow")
    line1: str | None = None
    landmark: str | None = None
    city: str | None = None
    pincode: str | None = None


class TMSItem(BaseModel):
    model_config = ConfigDict(extra="allow")
    sku: str | None = None
    name: str | None = None
    qty: int = 1


class NDREvent(BaseModel):
    model_config = ConfigDict(extra="allow")
    ndr_id: str
    awb: str
    brand: str | None = None
    reason_code: str
    courier_remark: str | None = None
    attempt_no: int = 1
    attempted_at: datetime | None = None
    payment_mode: str = "COD"
    cod_amount: int | float = 0
    customer: TMSCustomer | None = None
    address: TMSAddress | None = None
    items: list[TMSItem] = []
    status: str | None = None


class NDRListResponse(BaseModel):
    model_config = ConfigDict(extra="allow")
    data: list[NDREvent] = []
    page: int = 1
    per_page: int = 50
    total: int = 0
    next_page: int | None = None


class ShipmentTimelineEntry(BaseModel):
    model_config = ConfigDict(extra="allow")
    at: str | None = None
    event: str | None = None
    detail: Any = None


class ShipmentResponse(BaseModel):
    model_config = ConfigDict(extra="allow")
    awb: str
    brand: str | None = None
    status: str
    payment_mode: str | None = None
    cod_amount: int | float | None = None
    address: TMSAddress | None = None
    next_attempt: Any = None
    opted_out: bool = False
    timeline: list[ShipmentTimelineEntry] = []


class PincodeResponse(BaseModel):
    model_config = ConfigDict(extra="allow")
    pincode: str
    valid: bool = False
    serviceable: bool = False
