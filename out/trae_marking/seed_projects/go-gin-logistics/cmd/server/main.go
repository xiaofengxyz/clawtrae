package main

                    import "net/http"

                    func main() {
                        mux := http.NewServeMux()
                        mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
                            _, _ = w.Write([]byte("物流轨迹聚合服务 ok"))
                        })
                        _ = http.ListenAndServe(":8080", mux)
                    }
