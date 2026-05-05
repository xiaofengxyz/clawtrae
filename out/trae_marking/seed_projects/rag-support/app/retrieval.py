def score(query: str, document: str) -> float:
                    if not query or not document:
                        return 0.0
                    return len(set(query.split()) & set(document.split())) / max(1, len(set(query.split())))
