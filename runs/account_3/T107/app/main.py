from fastapi import FastAPI

                    app = FastAPI(title="风控规则服务")

                    @app.get("/health")
                    async def health():
                        return {"ok": True}
