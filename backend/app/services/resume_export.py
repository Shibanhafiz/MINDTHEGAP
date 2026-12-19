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

logger = logging.getLogger(__name__)


def _parse_resume_content(content: str) -> dict:
    """Parse the resume version content (JSON string) into a dict."""
    try:
        return json.loads(content)
    except (json.JSONDecodeError, TypeError):
        return {}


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
    
    # Save to buffer
    buf = BytesIO()
    doc.save(buf)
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
    
    # Personal info
    personal_info = resume_data.get('personal_info', {})
    if personal_info.get('full_name'):
        html_parts.append(f'<h1 style="text-align: center; margin-bottom: 0;">{personal_info["full_name"]}</h1>')
    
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
            contact_parts.append(f'<p style="margin: 2px 0; font-size: 10px;"><strong>{label_map[key]}:</strong> {personal_info[key]}</p>')
    
    if contact_parts:
        html_parts.append('<div style="margin-bottom: 20px; text-align: center;">' + ''.join(contact_parts) + '</div>')
    
    # Professional summary
    summary = resume_data.get('summary', '')
    if summary:
        html_parts.append(f'<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Professional Summary</h2>')
        html_parts.append(f'<p style="line-height: 1.6; margin: 10px 0;">{summary}</p>')
    
    # Work experience
    experiences = resume_data.get('experiences', [])
    if experiences:
        html_parts.append('<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Work Experience</h2>')
        for exp in experiences:
            html_parts.append(f'<div style="margin-bottom: 15px; page-break-inside: avoid;">')
            html_parts.append(f'<p><strong>{exp.get("job_title", "")} at {exp.get("company", "")}</strong>')
            dates = ''
            if exp.get('start_date'):
                dates += exp['start_date']
            if exp.get('end_date'):
                if exp.get('current'):
                    dates += ' (Current)'
                else:
                    dates += f' – {exp["end_date"]}'
            if dates:
                html_parts.append(f'<span style="font-size: 0.9em; color: #666;">{dates}</span>')
            html_parts.append(f'<p style="margin: 5px 0; line-height: 1.6;">{exp.get("description", "")}</p>')
            html_parts.append('</div>')
    
    # Education
    educations = resume_data.get('educations', [])
    if educations:
        html_parts.append('<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Education</h2>')
        for edu in educations:
            html_parts.append(f'<div style="margin-bottom: 15px; page-break-inside: avoid;">')
            html_parts.append(f'<p><strong>{edu.get("degree", "")} in {edu.get("field_of_study", "")}</strong> at {edu.get("institution", "")}</p>')
            dates = ''
            if edu.get('start_date'):
                dates += edu['start_date']
            if edu.get('end_date'):
                dates += f' – {edu["end_date"]}'
            if dates:
                html_parts.append(f'<p style="font-size: 0.9em; color: #666; margin: 5px 0;">{dates}</p>')
            html_parts.append(f'<p style="margin: 5px 0; line-height: 1.6; font-size: 0.9em;">{edu.get("description", "")}</p>')
            html_parts.append('</div>')
    
    # Projects
    projects = resume_data.get('projects', [])
    if projects:
        html_parts.append('<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Projects</h2>')
        for proj in projects:
            html_parts.append(f'<div style="margin-bottom: 15px; page-break-inside: avoid;">')
            html_parts.append(f'<p><strong>{proj.get("name", "")}</strong></p>')
            tech = proj.get('technologies', '')
            if tech:
                html_parts.append(f'<p style="font-size: 0.9em; color: #666; margin: 5px 0;">{tech}</p>')
            html_parts.append(f'<p style="margin: 5px 0; line-height: 1.6; font-size: 0.9em;">{proj.get("description", "")}</p>')
            html_parts.append('</div>')
    
    # Skills
    skills = resume_data.get('skills', [])
    if skills:
        html_parts.append('<h2 style="border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-top: 20px;">Skills</h2')
        tech_skills = [s.get('name', '') for s in skills if s.get('category') == 'technical']
        other_skills = [s.get('name', '') for s in skills if s.get('category') == 'other']
        
        if tech_skills:
            html_parts.append(f'<p style="margin: 5px 0;">Technologies: {", ".join(tech_skills[:10])}</p')
        if other_skills:
            html_parts.append(f'<p style="margin: 5px 0;">{", ".join(other_skills[:10])}</p')
    
    html = '<html><head><meta charset="UTF-8"><style>'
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
    html_parts.append('</style></head><body>')
    html_parts.append(''.join(html_parts))
    html_parts.append('</body></html>')
    
    return {'html': ''.join(html_parts), 'css': css}