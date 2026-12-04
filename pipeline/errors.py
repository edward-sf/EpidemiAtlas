"""Errors the pipeline raises on purpose, so callers can tell them from bugs."""


class ConfigError(Exception):
    """A configuration file is missing something or contradicts itself."""


class SourceFormatError(Exception):
    """An upstream file does not have the shape the pipeline expects."""


class DataIntegrityError(Exception):
    """Upstream data is present but breaks a rule the outputs depend on."""
