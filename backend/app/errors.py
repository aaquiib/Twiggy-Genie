class ServiceError(Exception):
    """A request the rules refuse. REST and MCP both turn this into a clear reply."""

    def __init__(self, code: str, message: str, suggestion: str = "", status: int = 409):
        super().__init__(message)
        self.code = code
        self.message = message
        self.suggestion = suggestion
        self.status = status
