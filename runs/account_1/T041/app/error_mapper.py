_ERROR_MESSAGES = {
    "DUPLICATE_RESERVATION": "Order already has an active reservation",
    "WAREHOUSE_NOT_FOUND": "Warehouse not found",
    "CARRIER_NOT_FOUND": "Carrier not found",
    "INSUFFICIENT_WAREHOUSE_CAPACITY": "Insufficient warehouse capacity",
    "INSUFFICIENT_CARRIER_QUOTA": "Insufficient carrier quota",
    "RESERVATION_NOT_FOUND": "Reservation not found",
    "RESERVATION_ALREADY_RELEASED": "Reservation already released"
}


def map_error(code: str) -> dict:
    """将错误代码映射为错误响应"""
    return {
        "error": _ERROR_MESSAGES.get(code, "Unknown error"),
        "code": code
    }


def success_response(data: dict) -> dict:
    """成功响应"""
    return {"status": "success", **data}
