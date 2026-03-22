"""
Resume Parser -- extracts text from PDF and DOCX files.
"""

import io
import logging

logger = logging.getLogger(__name__)


class ResumeParser:
    """Extract text content from uploaded resume files (PDF, DOCX)."""

    def parse_pdf(self, file_bytes: bytes) -> str:
        """Extract text from PDF bytes using pdfplumber."""
        try:
            import pdfplumber

            text_parts = []
            with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
                for page in pdf.pages:
                    page_text = page.extract_text()
                    if page_text:
                        text_parts.append(page_text)
            return "\n\n".join(text_parts)
        except Exception as exc:
            logger.error("PDF parsing failed: %s", exc, exc_info=True)
            return ""

    def parse_docx(self, file_bytes: bytes) -> str:
        """Extract text from DOCX bytes using python-docx."""
        try:
            from docx import Document

            doc = Document(io.BytesIO(file_bytes))
            paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
            return "\n\n".join(paragraphs)
        except Exception as exc:
            logger.error("DOCX parsing failed: %s", exc, exc_info=True)
            return ""

    def parse(self, file_bytes: bytes, filename: str) -> str:
        """Auto-detect format from filename extension and extract text."""
        if not file_bytes or not filename:
            return ""

        ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

        if ext == "pdf":
            return self.parse_pdf(file_bytes)
        elif ext == "docx":
            return self.parse_docx(file_bytes)
        elif ext == "doc":
            # Try the docx parser as a fallback for .doc files
            logger.info("Attempting to parse .doc file with docx parser as fallback")
            result = self.parse_docx(file_bytes)
            if not result:
                logger.warning(
                    ".doc file could not be parsed with docx parser. "
                    "Please convert to .docx or .pdf for best results."
                )
            return result
        else:
            logger.warning("Unsupported file extension: %s", ext)
            return ""
