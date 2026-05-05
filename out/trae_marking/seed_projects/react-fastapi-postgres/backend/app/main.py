from fastapi import FastAPI

                    app = FastAPI(title="门诊预约排班系统")

                    @app.get("/api/items")
                    async def list_items():
                        return {"items": []}
