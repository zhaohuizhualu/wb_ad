"""领域错误。

service 层不感知 HTTP：它只抛出「请求不合法 / 目标不存在」这类语义错误，
由 main.py 里统一的异常处理器映射成状态码。这样 service 可以被脚本、
定时任务、测试直接复用，不需要伪造 HTTP 上下文。
"""


class DomainError(Exception):
    status_code = 400
    default_message = "请求无法处理"

    def __init__(self, message: str = ""):
        super().__init__(message or self.default_message)


class NotFoundError(DomainError):
    status_code = 404
    default_message = "目标不存在"


class InvalidRequestError(DomainError):
    status_code = 400
    default_message = "请求参数不合法"


class ConflictError(DomainError):
    status_code = 400
    default_message = "存在冲突"


class InternalError(DomainError):
    status_code = 500
    default_message = "服务内部错误"
