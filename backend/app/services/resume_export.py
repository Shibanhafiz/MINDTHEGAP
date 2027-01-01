import html
import json
import logging
import base64
from datetime import datetime
from typing import Optional, Dict, Any

from sqlalchemy.orm import Session
from sqlalchemy import select

from io import BytesIO

# python-docx is available
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_ORIENT

# ReportLab is available for PDF generation
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib.colors import HexColor
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_JUSTIFY

logger = logging.getLogger(__name__)


def _parse_resume_content(content: str) -> dict:
    """Parse the resume version content (JSON string) into a dict."""
    try:
        return json.loads(content)
    except (json.JSONDecodeError, TypeError):
        return {}


def _esc(value: Any) -> str:
    """Escape user-controlled text before inserting it into HTML or ReportLab markup."""
    return html.escape("" if value is None else str(value), quote=True)


def _accepted_rewrite_notes(resume_data: dict) -> list[tuple[str, str]]:
    """Return accepted rewrites that are not safely auto-mapped to structured fields.

    professional_summary is mapped to `summary`; other sections are preserved as explicit notes.
    """
    raw = resume_data.get("accepted_rewrites")
    if not isinstance(raw, dict):
        return []
    labels = {
        "professional_summary": "Professional summary",
        "work_experience": "Work experience",
        "project_descriptions": "Project descriptions",
        "skills": "Skills",
        "achievements": "Achievements",
        "certifications_education": "Certifications / education",
    }
    notes: list[tuple[str, str]] = []
    for key in ["work_experience", "project_descriptions", "skills", "achievements", "certifications_education", "professional_summary"]:
        val = raw.get(key)
        if not isinstance(val, dict):
            continue
        text = val.get("rewritten_content")
        if not isinstance(text, str) or not text.strip():
            continue
        # professional_summary is already mapped to summary; include note only if summary differs/missing would be confusing? keep as traceable note only for unmapped sections.
        if key == "professional_summary":
            continue
        notes.append((labels.get(key, key), text.strip()))
    return notes


def generate_docx(resume_data: dict, template: str = "professional") -> BytesIO:
    """Generate a DOCX resume using python-docx.

    Args:
        resume_data: Parsed resume content dict
        template: Template name (professional, modern, minimal)

    Returns:
        BytesIO buffer containing the DOCX file
    """
    doc = Document()

    # Set default style
    style = doc.styles['Normal']
    font = style.font
    font.name = 'Calibri'
    font.size = Pt(11)

    # Set margins based on template
    section = doc.sections[0]
    if template == "minimal":
        section.top_margin = Inches(0.5)
        section.bottom_margin = Inches(0.5)
        section.left_margin = Inches(0.5)
        section.right_margin = Inches(0.5)
    elif template == "modern":
        section.top_margin = Inches(0.75)
        section.bottom_margin = Inches(0.75)
        section.left_margin = Inches(0.6)
        section.right_margin = Inches(0.6)
    else:  # professional
        section.top_margin = Inches(1.0)
        section.bottom_margin = Inches(1.0)
        section.left_margin = Inches(1.0)
        section.right_margin = Inches(1.0)

    # Add personal information
    personal_info = resume_data.get('personal_info', {})
    if personal_info.get('full_name'):
        p = doc.add_paragraph()
        run = p.add_run(personal_info['full_name'])
        run.bold = True
        run.font.size = Pt(16 if template == "minimal" else 14)
        run.font.name = 'Calibri'
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER

    contact_info = {}
    for key in ['email', 'phone', 'location', 'linkedin_url', 'github_url', 'portfolio_url']:
        if personal_info.get(key):
            contact_info[key] = personal_info[key]

    if contact_info:
        p = doc.add_paragraph()
        contact_text = ' | '.join([
            v for v in contact_info.values() if v
        ])
        run = p.add_run(contact_text)
        run.font.size = Pt(10 if template == "minimal" else 11)
        run.font.name = 'Calibri'
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER

    # Add professional summary
    summary = resume_data.get('summary', '')
    if summary:
        p = doc.add_paragraph()
        run = p.add_run('Professional Summary')
        run.bold = True
        run.font.size = Pt(12 if template != "minimal" else 11)
        run.font.name = 'Calibri'
        run = p.add_run(f'\n{summary}')
        run.font.size = Pt(11 if template != "minimal" else 10)
        run.font.name = 'Calibri'
        p.paragraph_format.space_after = Pt(6)

    # Add work experience
    experiences = resume_data.get('experiences', [])
    if experiences:
        p = doc.add_paragraph()
        run = p.add_run('Work Experience')
        run.bold = True
        run.font.size = Pt(12 if template != "minimal" else 11)
        run.font.name = 'Calibri'

        for exp in experiences:
            p = doc.add_paragraph()
            run = p.add_run(f'{exp.get("job_title", "")} at {exp.get("company", "")}')
            run.bold = True
            run.font.size = Pt(11 if template != "minimal" else 10)
            run.font.name = 'Calibri'

            dates = ''
            if exp.get('start_date'):
                dates += exp['start_date']
            if exp.get('end_date'):
                if exp.get('current'):
                    dates += ' (Current)'
                else:
                    dates += f' – {exp["end_date"]}'
            if dates:
                run2 = p.add_run(dates)
                run2.font.size = Pt(10 if template != "minimal" else 9)
                run2.font.name = 'Calibri'

            description = exp.get('description', '')
            if description:
                p2 = doc.add_paragraph(style='List Bullet')
                run3 = p2.add_run(description)
                run3.font.size = Pt(10 if template != "minimal" else 9)
                run3.font.name = 'Calibri'
                p2.paragraph_format.space_after = Pt(3)

    # Add education
    educations = resume_data.get('educations', [])
    if educations:
        p = doc.add_paragraph()
        run = p.add_run('Education')
        run.bold = True
        run.font.size = Pt(12 if template != "minimal" else 11)
        run.font.name = 'Calibri'

        for edu in educations:
            p = doc.add_paragraph()
            run = p.add_run(f'{edu.get("degree", "")} in {edu.get("field_of_study", "")}')
            run.bold = True
            run.font.size = Pt(11 if template != "minimal" else 10)
            run.font.name = 'Calibri'

            institution = edu.get('institution', '')
            if institution:
                run2 = p.add_run(f' at {institution}')
                run2.font.size = Pt(10 if template != "minimal" else 9)
                run2.font.name = 'Calibri'

            dates = ''
            if edu.get('start_date'):
                dates += edu['start_date']
            if edu.get('end_date'):
                dates += f' – {edu["end_date"]}'
            if dates:
                run3 = p.add_run(dates)
                run3.font.size = Pt(10 if template != "minimal" else 9)
                run3.font.name = 'Calibri'

            description = edu.get('description', '')
            if description:
                p2 = doc.add_paragraph(style='List Bullet')
                run4 = p2.add_run(description)
                run4.font.size = Pt(10 if template != "minimal" else 9)
                run4.font.name = 'Calibri'
                p2.paragraph_format.space_after = Pt(3)

    # Add projects
    projects = resume_data.get('projects', [])
    if projects:
        p = doc.add_paragraph()
        run = p.add_run('Projects')
        run.bold = True
        run.font.size = Pt(12 if template != "minimal" else 11)
        run.font.name = 'Calibri'

        for proj in projects:
            p = doc.add_paragraph()
            run = p.add_run(proj.get('name', ''))
            run.bold = True
            run.font.size = Pt(11 if template != "minimal" else 10)
            run.font.name = 'Calibri'

            tech = proj.get('technologies', '')
            if tech:
                run2 = p.add_run(f' – {tech}')
                run2.font.size = Pt(10 if template != "minimal" else 9)
                run2.font.name = 'Calibri'

            desc = proj.get('description', '')
            if desc:
                p2 = doc.add_paragraph(style='List Bullet')
                run3 = p2.add_run(desc)
                run3.font.size = Pt(10 if template != "minimal" else 9)
                run3.font.name = 'Calibri'
                p2.paragraph_format.space_after = Pt(2)

            # Add URLs
            proj_url = proj.get('project_url', '')
            if proj_url:
                p3 = doc.add_paragraph()
                run4 = p3.add_run(f'Project URL: {proj_url}')
                run4.font.size = Pt(9 if template != "minimal" else 10)
                run4.font.name = 'Calibri'
                p3.paragraph_format.space_after = Pt(2)

            github_url = proj.get('github_url', '')
            if github_url:
                p4 = doc.add_paragraph()
                run5 = p4.add_run(f'GitHub: {github_url}')
                run5.font.size = Pt(9 if template != "minimal" else 10)
                run5.font.name = 'Calibri'
                p4.paragraph_format.space_after = Pt(2)

    # Add skills
    skills = resume_data.get('skills', [])
    if skills:
        p = doc.add_paragraph()
        run = p.add_run('Skills')
        run.bold = True
        run.font.size = Pt(12 if template != "minimal" else 11)
        run.font.name = 'Calibri'

        tech_skills = [s.get('name', '') for s in skills if s.get('category') == 'technical']
        other_skills = [s.get('name', '') for s in skills if s.get('category') == 'other']

        if tech_skills:
            p2 = doc.add_paragraph(style='List Bullet')
            run2 = p2.add_run(', '.join(tech_skills[:10]))
            run2.font.size = Pt(10 if template != "minimal" else 9)
            run2.font.name = 'Calibri'

        if other_skills:
            p3 = doc.add_paragraph(style='List Bullet')
            run3 = p3.add_run(', '.join(other_skills[:10]))
            run3.font.size = Pt(10 if template != "minimal" else 9)
            run3.font.name = 'Calibri'

    accepted_notes = _accepted_rewrite_notes(resume_data)
    if accepted_notes:
        p = doc.add_paragraph()
        run = p.add_run('Accepted Rewrite Suggestions (review/applied manually)')
        run.bold = True
        run.font.size = Pt(12 if template != "minimal" else 11)
        run.font.name = 'Calibri'
        for label, text in accepted_notes:
            p_label = doc.add_paragraph()
            run_label = p_label.add_run(label)
            run_label.bold = True
            run_label.font.size = Pt(10 if template != "minimal" else 9)
            run_label.font.name = 'Calibri'
            p_text = doc.add_paragraph()
            run_text = p_text.add_run(text)
            run_text.font.size = Pt(10 if template != "minimal" else 9)
            run_text.font.name = 'Calibri'

    # Save to buffer
    buf = BytesIO()
    doc.save(buf)
    buf.seek(0)
    return buf


def generate_pdf(resume_data: dict, template: str = "professional") -> BytesIO:
    """Generate a PDF resume using ReportLab.

    Args:
        resume_data: Parsed resume content dict
        template: Template name (professional, modern, minimal)

    Returns:
        BytesIO buffer containing the PDF file
    """
    buf = BytesIO()

    # Create the PDF document
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        topMargin=0.75 * inch,
        bottomMargin=0.75 * inch,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
    )

    # Build styles
    styles = getSampleStyleSheet()

    # Custom styles
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=16 if template != "minimal" else 14,
        leading=20 if template != "minimal" else 18,
        textColor=HexColor('#1a1a1a'),
        alignment=TA_CENTER,
        spaceAfter=6,
    )

    heading2_style = ParagraphStyle(
        'CustomHeading2',
        parent=styles['Heading2'],
        fontSize=13 if template != "minimal" else 11,
        leading=16 if template != "minimal" else 14,
        textColor=HexColor('#1a1a1a'),
        spaceBefore=12,
        spaceAfter=6,
    )

    heading3_style = ParagraphStyle(
        'CustomHeading3',
        parent=styles['Heading3'],
        fontSize=11 if template != "minimal" else 10,
        leading=14 if template != "minimal" else 12,
        textColor=HexColor('#2d3748'),
        spaceBefore=8,
        spaceAfter=4,
    )

    body_style = ParagraphStyle(
        'CustomBody',
        parent=styles['Normal'],
        fontSize=10 if template != "minimal" else 9,
        leading=13 if template != "minimal" else 12,
        textColor=HexColor('#2d3748'),
        spaceAfter=3,
    )

    contact_style = ParagraphStyle(
        'CustomContact',
        parent=styles['Normal'],
        fontSize=9 if template != "minimal" else 10,
        leading=12,
        textColor=HexColor('#4a5568'),
        alignment=TA_CENTER,
        spaceAfter=2,
    )

    # Build story (content list). Every user-controlled value is escaped before
    # reaching ReportLab's XML-like Paragraph parser; static template markup stays.
    story = []

    # Personal information - name
    personal_info = resume_data.get('personal_info', {})
    if personal_info.get('full_name'):
        story.append(Paragraph(_esc(personal_info['full_name']), title_style))
        story.append(Spacer(1, 4))

    # Contact information
    contact_parts = []
    for key in ['email', 'phone', 'location', 'linkedin_url', 'github_url', 'portfolio_url']:
        if personal_info.get(key):
            label_map = {
                'email': 'Email',
                'phone': 'Phone',
                'location': 'Location',
                'linkedin_url': 'LinkedIn',
                'github_url': 'GitHub',
                'portfolio_url': 'Portfolio',
            }
            contact_parts.append(f'<strong>{label_map[key]}:</strong> {_esc(personal_info[key])}')

    if contact_parts:
        story.append(Paragraph(' | '.join(contact_parts), contact_style))
        story.append(Spacer(1, 4))

    # Professional summary
    summary = resume_data.get('summary', '')
    if summary:
        story.append(Paragraph('Professional Summary', heading2_style))
        story.append(Paragraph(_esc(summary), body_style))
        story.append(Spacer(1, 6))

    # Work experience
    experiences = resume_data.get('experiences', [])
    if experiences:
        story.append(Paragraph('Work Experience', heading2_style))

        for exp in experiences:
            job_title = exp.get('job_title', '')
            company = exp.get('company', '')
            description = exp.get('description', '')

            # Job title and company
            story.append(Paragraph(
                f'<b>{_esc(job_title)}</b> at {_esc(company)}',
                ParagraphStyle('ExpTitle', parent=body_style, fontSize=10 if template != "minimal" else 9, leading=13)
            ))

            # Dates
            dates = ''
            if exp.get('start_date'):
                dates += str(exp['start_date'])
            if exp.get('end_date'):
                if exp.get('current'):
                    dates += ' (Current)'
                else:
                    dates += f' – {exp["end_date"]}'
            if dates:
                story.append(Paragraph(_esc(dates), ParagraphStyle('ExpDate', parent=body_style, fontSize=9, leading=12, textColor=HexColor('#4a5568'))))

            # Description
            if description:
                story.append(Paragraph(_esc(description), body_style))

            story.append(Spacer(1, 4))

    # Education
    educations = resume_data.get('educations', [])
    if educations:
        story.append(Paragraph('Education', heading2_style))

        for edu in educations:
            degree = edu.get('degree', '')
            field = edu.get('field_of_study', '')
            institution = edu.get('institution', '')
            description = edu.get('description', '')

            edu_text = f'{degree} in {field}' if degree and field else ''
            if institution:
                edu_text += f' at {institution}'

            story.append(Paragraph(_esc(edu_text), ParagraphStyle('EduInfo', parent=body_style, fontSize=10 if template != "minimal" else 9, leading=13)))

            if dates := (
                (edu.get('start_date') or '') + ' – ' + (edu.get('end_date') or '')
            ).strip(' – '):
                story.append(Paragraph(_esc(dates.strip(' – ')), ParagraphStyle('EduDate', parent=body_style, fontSize=9, leading=12, textColor=HexColor('#4a5568'))))

            if description:
                story.append(Paragraph(_esc(description), body_style))

            story.append(Spacer(1, 4))

    # Projects
    projects = resume_data.get('projects', [])
    if projects:
        story.append(Paragraph('Projects', heading2_style))

        for proj in projects:
            name = proj.get('name', '')
            description = proj.get('description', '')
            technologies = proj.get('technologies', '')

            if name:
                story.append(Paragraph(_esc(name), ParagraphStyle('ProjName', parent=body_style, fontSize=10 if template != "minimal" else 9, leading=13)))

            if technologies:
                story.append(Paragraph(_esc(technologies), ParagraphStyle('ProjTech', parent=body_style, fontSize=9, leading=12, textColor=HexColor('#4a5568'))))

            if description:
                story.append(Paragraph(_esc(description), body_style))

            story.append(Spacer(1, 4))

    # Skills
    skills = resume_data.get('skills', [])
    if skills:
        story.append(Paragraph('Skills', heading2_style))

        tech_skills = [_esc(s.get('name', '')) for s in skills if s.get('category') == 'technical']
        other_skills = [_esc(s.get('name', '')) for s in skills if s.get('category') == 'other']

        if tech_skills:
            story.append(Paragraph(', '.join(tech_skills[:10]), body_style))

        if other_skills:
            story.append(Paragraph(', '.join(other_skills[:10]), body_style))

    accepted_notes = _accepted_rewrite_notes(resume_data)
    if accepted_notes:
        story.append(Paragraph('Accepted Rewrite Suggestions (review/applied manually)', heading2_style))
        for label, text in accepted_notes:
            story.append(Paragraph(f'<b>{_esc(label)}</b>', ParagraphStyle('RewriteNoteLabel', parent=body_style, fontSize=10, leading=13)))
            story.append(Paragraph(_esc(text), body_style))

    # Build PDF
    doc.build(story)
    buf.seek(0)
    return buf


def generate_pdf_html(resume_data: dict, template: str = "professional") -> dict:
    """Generate HTML and CSS for PDF rendering.

    Note: Actual PDF generation would require a library like WeasyPrint or ReportLab.
    This function returns the HTML/CSS that can be used with such a library.

    Args:
        resume_data: Parsed resume content dict
        template: Template name

    Returns:
        dict with html and css keys
    """
    # Build HTML based on template
    html_parts = []

    # Personal info (every user-controlled value is escaped; static markup is preserved)
    personal_info = resume_data.get('personal_info', {})
    if personal_info.get('full_name'):
        html_parts.append(f'<h1 style="text-align: center; margin-bottom: 0;">{_esc(personal_info["full_name"])}</h1>')

    contact_parts = []
    for key in ['email', 'phone', 'location', 'linkedin_url', 'github_url', 'portfolio_url']:
        if personal_info.get(key):
            label_map = {
                'email': 'Email',
                'phone': 'Phone',
                'location': 'Location',
                'linkedin_url': 'LinkedIn',
                'github_url': 'GitHub',
                'portfolio_url': 'Portfolio',
            }
            contact_parts.append(f'<p style="margin: 2px 0; font-size: 10px;"><strong>{label_map[key]}:</strong> {_esc(personal_info[key])}</p>')

    if contact_parts:
        html_parts.append('<div style="margin-bottom: 20px; text-align: center;">' + ''.join(contact_parts) + '</div>')

    # Professional summary
    summary = resume_data.get('summary', '')
    if summary:
        html_parts.append(f'<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Professional Summary</h2>')
        html_parts.append(f'<p style="line-height: 1.6; margin: 10px 0;">{_esc(summary)}</p>')

    # Work experience
    experiences = resume_data.get('experiences', [])
    if experiences:
        html_parts.append('<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Work Experience</h2>')
        for exp in experiences:
            html_parts.append(f'<div style="margin-bottom: 15px; page-break-inside: avoid;">')
            html_parts.append(f'<p><strong>{_esc(exp.get("job_title", ""))} at {_esc(exp.get("company", ""))}</strong>')
            dates = ''
            if exp.get('start_date'):
                dates += str(exp['start_date'])
            if exp.get('end_date'):
                if exp.get('current'):
                    dates += ' (Current)'
                else:
                    dates += f' – {exp["end_date"]}'
            if dates:
                html_parts.append(f'<span style="font-size: 0.9em; color: #666;">{_esc(dates)}</span>')
            html_parts.append(f'<p style="margin: 5px 0; line-height: 1.6;">{_esc(exp.get("description", ""))}</p>')
            html_parts.append('</div>')

    # Education
    educations = resume_data.get('educations', [])
    if educations:
        html_parts.append('<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Education</h2>')
        for edu in educations:
            html_parts.append(f'<div style="margin-bottom: 15px; page-break-inside: avoid;">')
            html_parts.append(f'<p><strong>{_esc(edu.get("degree", ""))} in {_esc(edu.get("field_of_study", ""))}</strong> at {_esc(edu.get("institution", ""))}</p>')
            dates = ''
            if edu.get('start_date'):
                dates += str(edu['start_date'])
            if edu.get('end_date'):
                dates += f' – {edu["end_date"]}'
            if dates:
                html_parts.append(f'<p style="font-size: 0.9em; color: #666; margin: 5px 0;">{_esc(dates)}</p>')
            html_parts.append(f'<p style="margin: 5px 0; line-height: 1.6; font-size: 0.9em;">{_esc(edu.get("description", ""))}</p>')
            html_parts.append('</div>')

    # Projects
    projects = resume_data.get('projects', [])
    if projects:
        html_parts.append('<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Projects</h2>')
        for proj in projects:
            html_parts.append(f'<div style="margin-bottom: 15px; page-break-inside: avoid;">')
            html_parts.append(f'<p><strong>{_esc(proj.get("name", ""))}</strong></p>')
            tech = proj.get('technologies', '')
            if tech:
                html_parts.append(f'<p style="font-size: 0.9em; color: #666; margin: 5px 0;">{_esc(tech)}</p>')
            html_parts.append(f'<p style="margin: 5px 0; line-height: 1.6; font-size: 0.9em;">{_esc(proj.get("description", ""))}</p>')
            html_parts.append('</div>')

    # Skills
    skills = resume_data.get('skills', [])
    if skills:
        html_parts.append('<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Skills</h2>')
        tech_skills = [_esc(s.get('name', '')) for s in skills if s.get('category') == 'technical']
        other_skills = [_esc(s.get('name', '')) for s in skills if s.get('category') == 'other']

        if tech_skills:
            html_parts.append(f'<p style="margin: 5px 0;">Technologies: {", ".join(tech_skills[:10])}</p>')
        if other_skills:
            html_parts.append(f'<p style="margin: 5px 0;">{", ".join(other_skills[:10])}</p>')

    accepted_notes = _accepted_rewrite_notes(resume_data)
    if accepted_notes:
        html_parts.append('<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Accepted Rewrite Suggestions (review/applied manually)</h2>')
        for label, text in accepted_notes:
            html_parts.append(f'<p><strong>{_esc(label)}</strong></p>')
            html_parts.append(f'<p style="margin: 5px 0; line-height: 1.6; font-size: 0.9em;">{_esc(text)}</p>')

    css = f'''
    @page {{
        size: A4;
        margin: {1.0 if template == "professional" else 0.75 if template == "modern" else 0.5}in 1.0in 1.0in 1.0in;
        font-family: Calibri, sans-serif;
    }}
    body {{
        margin: 0;
        padding: 0 1in;
        font-family: Calibri, sans-serif;
        line-height: 1.6;
        color: #333;
    }}
    h1 {{ font-size: 16pt; text-align: center; margin-bottom: 8px; }}
    h2 {{ font-size: 13pt; border-bottom: 1px solid #ddd; padding-bottom: 8px; margin-top: 20px; }}
    h3 {{ font-size: 11pt; margin-top: 15px; }}
    p {{ margin: 5px 0; }}
    ul {{ margin: 5px 0; padding-left: 20px; }}
    '''
    body_html = ''.join(html_parts)
    html_doc = (
        '<html><head><meta charset="UTF-8">'
        f'<style>{css}</style></head><body>{body_html}</body></html>'
    )
    return {'html': html_doc, 'css': css}