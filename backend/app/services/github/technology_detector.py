"""Deterministic technology detection from repository files and manifests.

Detection is evidence based: a technology is only reported when a
supported file (for example ``package.json`` or ``requirements.txt``)
or dependency (for example ``react`` in ``package.json``) is found.
README mentions are never used as evidence.
"""

MANIFEST_PATHS = {
    "package.json",
    "requirements.txt",
    "pyproject.toml",
    "setup.py",
    "pom.xml",
    "build.gradle",
}

DEPENDENCY_MATCHERS = [
    ("React", ("react",), "react listed in package.json dependencies/devDependencies"),
    ("Next.js", ("next",), "next listed in package.json dependencies/devDependencies"),
    ("TypeScript", ("typescript",), "typescript listed in package.json dependencies/devDependencies"),
    ("FastAPI", ("fastapi",), "fastapi listed in a Python dependency file"),
    ("Scikit-learn", ("scikit-learn",), "scikit-learn listed in a Python dependency file"),
    ("TensorFlow", ("tensorflow",), "tensorflow listed in a Python dependency file"),
    ("PyTorch", ("pytorch", "torch"), "pytorch or torch listed in a Python dependency file"),
    ("spaCy", ("spacy",), "spacy listed in a Python dependency file"),
    ("PostgreSQL", ("psycopg2", "psycopg", "postgresql"), "PostgreSQL listed in a Python dependency file"),
    ("MySQL", ("mysqlclient", "pymysql"), "MySQL listed in a Python dependency file"),
    ("MongoDB", ("pymongo", "mongoose"), "MongoDB listed in a package.json dependency"),
]


def _add(findings: dict[str, dict], technology_name: str, detection_source: str, evidence: str, confidence: str) -> None:
    if technology_name not in findings:
        findings[technology_name] = {
            "technology_name": technology_name,
            "detection_source": detection_source,
            "evidence_description": evidence,
            "confidence_level": confidence,
        }


def detect_technologies(file_paths: list[str], manifest_contents: dict[str, str]) -> list[dict]:
    """Detect technologies from file presence and manifest dependencies."""
    findings: dict[str, dict] = {}
    lower_paths = [path.lower() for path in file_paths]
    names = {path.rsplit("/", 1)[-1] for path in lower_paths}
    path_set = set(lower_paths)

    def has_name(name: str) -> bool:
        return name.lower() in names

    def has_path(path: str) -> bool:
        return path.lower() in path_set

    # File presence rules.
    if has_name("requirements.txt") or has_name("pyproject.toml") or has_name("setup.py"):
        _add(findings, "Python", "manifest_file", "Python dependency or build configuration file present.", "strong")
    if any(path.endswith(".py") for path in lower_paths):
        _add(findings, "Python", "source_file", "Python source files present.", "moderate")
    if has_name("package.json"):
        _add(findings, "JavaScript", "manifest_file", "package.json present.", "strong")
    if any(path.endswith(".js") or path.endswith(".jsx") for path in lower_paths):
        _add(findings, "JavaScript", "source_file", "JavaScript source files present.", "moderate")
    if has_name("tsconfig.json") or any(path.endswith(".ts") or path.endswith(".tsx") for path in lower_paths):
        if has_name("tsconfig.json"):
            _add(findings, "TypeScript", "config_file", "tsconfig.json present.", "moderate")
        else:
            _add(findings, "TypeScript", "source_file", "TypeScript source files present.", "moderate")
    if has_name("pom.xml") or has_name("build.gradle"):
        _add(findings, "Java", "manifest_file", "Java build configuration file present.", "strong")
    if any(path.endswith(".java") for path in lower_paths):
        _add(findings, "Java", "source_file", "Java source files present.", "moderate")
    if has_name("dockerfile"):
        _add(findings, "Docker", "config_file", "Dockerfile present.", "strong")
    if has_name("docker-compose.yml") or has_name("compose.yaml") or has_name("docker-compose.yaml"):
        _add(findings, "Docker", "config_file", "Docker compose configuration present.", "strong")
    if any(path.startswith(".github/workflows/") for path in lower_paths):
        _add(findings, "GitHub Actions", "workflow_file", "GitHub Actions workflow files present.", "strong")

    # Dependency rules from manifest contents.
    for path, text in manifest_contents.items():
        if path == "package.json":
            import json

            try:
                data = json.loads(text)
            except ValueError:
                continue
            dependencies = {}
            for section in ("dependencies", "devDependencies"):
                value = data.get(section)
                if isinstance(value, dict):
                    dependencies.update(value)
            for technology_name, patterns, evidence in DEPENDENCY_MATCHERS:
                if any(pattern in dependencies for pattern in patterns):
                    _add(findings, technology_name, "dependency", evidence, "strong")
        else:
            for technology_name, patterns, evidence in DEPENDENCY_MATCHERS:
                if any(pattern in text for pattern in patterns):
                    _add(findings, technology_name, "dependency", evidence, "strong")

    return list(findings.values())
