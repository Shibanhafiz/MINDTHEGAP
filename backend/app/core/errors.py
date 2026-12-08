class AppError(Exception):
    pass


class ConfigurationError(AppError):
    pass


class NotFoundError(AppError):
    pass


class ForbiddenError(AppError):
    pass
