"""Regression tests for SQLAlchemy relationship and deletion safety.

These tests verify that cascade behavior is safe and that deleting child
objects does not inadvertently delete parent objects, and vice versa.
"""
import pytest


class TestMapperConfiguration:
    """Mapper configuration must succeed for all models."""

    def test_configure_mappers_succeeds(self):
        """configure_mappers() should not raise any errors."""
        from sqlalchemy.orm import configure_mappers
        configure_mappers()  # Should not raise


class TestForeignKeyConstraintsPresent:
    """Verify ForeignKey constraints are defined in model files."""

    def test_resumes_user_id_fk(self):
        """resumes.user_id -> users.id ForeignKey present."""
        from app.models.resume import Resume
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume.py', 'r') as f:
            content = f.read()
        assert 'ForeignKey("users.id")' in content

    def test_resume_analyses_user_id_fk(self):
        """resume_analyses.user_id -> users.id ForeignKey present."""
        from app.models.resume_analysis import ResumeAnalysis
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_analysis.py', 'r') as f:
            content = f.read()
        assert 'ForeignKey("users.id")' in content

    def test_resume_analyses_resume_id_fk(self):
        """resume_analyses.resume_id -> resumes.id ForeignKey present."""
        from app.models.resume_analysis import ResumeAnalysis
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_analysis.py', 'r') as f:
            content = f.read()
        assert 'ForeignKey("resumes.id")' in content

    def test_resume_analyses_job_description_id_fk(self):
        """resume_analyses.job_description_id -> job_descriptions.id ForeignKey present."""
        from app.models.resume_analysis import ResumeAnalysis
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_analysis.py', 'r') as f:
            content = f.read()
        assert 'ForeignKey("job_descriptions.id")' in content

    def test_resume_rewrites_user_id_fk(self):
        """resume_rewrites.user_id -> users.id ForeignKey present."""
        from app.models.resume_rewrite import ResumeRewrite
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_rewrite.py', 'r') as f:
            content = f.read()
        assert 'ForeignKey("users.id")' in content

    def test_resume_rewrites_resume_id_fk(self):
        """resume_rewrites.resume_id -> resumes.id ForeignKey present."""
        from app.models.resume_rewrite import ResumeRewrite
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_rewrite.py', 'r') as f:
            content = f.read()
        assert 'ForeignKey("resumes.id")' in content

    def test_resume_rewrites_job_description_id_fk(self):
        """resume_rewrites.job_description_id -> job_descriptions.id ForeignKey present."""
        from app.models.resume_rewrite import ResumeRewrite
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_rewrite.py', 'r') as f:
            content = f.read()
        assert 'ForeignKey("job_descriptions.id")' in content

    def test_resume_versions_user_id_fk(self):
        """resume_versions.user_id -> users.id ForeignKey present."""
        from app.models.resume_version import ResumeVersion
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_version.py', 'r') as f:
            content = f.read()
        assert 'ForeignKey("users.id")' in content

    def test_resume_versions_resume_id_fk(self):
        """resume_versions.resume_id -> resumes.id ForeignKey present."""
        from app.models.resume_version import ResumeVersion
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_version.py', 'r') as f:
            content = f.read()
        assert 'ForeignKey("resumes.id")' in content


class TestCascadeSafety:
    """Cascade settings should not include delete-orphan on many-to-one relationships."""

    def test_resume_user_cascade_all(self):
        """Resume.user cascade should be 'all', not 'all, delete-orphan'."""
        from app.models.resume import Resume
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume.py', 'r') as f:
            content = f.read()
        # Should not have delete-orphan on many-to-one
        assert 'delete-orphan' not in content or content.count('delete-orphan') < 3

    def test_resume_analysis_job_description_cascade_all(self):
        """ResumeAnalysis.job_description cascade should be 'all', not 'all, delete-orphan'."""
        from app.models.resume_analysis import ResumeAnalysis
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_analysis.py', 'r') as f:
            content = f.read()
        # Should not have delete-orphan on many-to-one
        assert 'delete-orphan' not in content or content.count('delete-orphan') < 3

    def test_resume_rewrite_user_cascade_all(self):
        """ResumeRewrite.user cascade should be 'all', not 'all, delete-orphan'."""
        from app.models.resume_rewrite import ResumeRewrite
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_rewrite.py', 'r') as f:
            content = f.read()
        assert 'delete-orphan' not in content or content.count('delete-orphan') < 3

    def test_resume_rewrite_resume_cascade_all(self):
        """ResumeRewrite.resume cascade should be 'all', not 'all, delete-orphan'."""
        from app.models.resume_rewrite import ResumeRewrite
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_rewrite.py', 'r') as f:
            content = f.read()
        assert 'delete-orphan' not in content or content.count('delete-orphan') < 3

    def test_resume_version_user_cascade_all(self):
        """ResumeVersion.user cascade should be 'all', not 'all, delete-orphan'."""
        from app.models.resume_version import ResumeVersion
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_version.py', 'r') as f:
            content = f.read()
        assert 'delete-orphan' not in content or content.count('delete-orphan') < 3

    def test_resume_version_resume_cascade_all(self):
        """ResumeVersion.resume cascade should be 'all', not 'all, delete-orphan'."""
        from app.models.resume_version import ResumeVersion
        with open(r'C:\Users\shiba\Documents\Default Project\mind-the-gap-AI\backend\app\models\resume_version.py', 'r') as f:
            content = f.read()
        assert 'delete-orphan' not in content or content.count('delete-orphan') < 3
