package service

                    func NormalizeStatus(status string) string {
                        if status == "" {
                            return "pending"
                        }
                        return status
                    }
