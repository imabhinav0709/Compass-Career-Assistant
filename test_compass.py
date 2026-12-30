import unittest
from io import BytesIO
from unittest.mock import patch

from docx import Document
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

import server
from ranking import format_jobs

client = TestClient(server.app)


@patch.object(server, "key", None)
@patch.object(server, "portal", None)
class Tests(unittest.TestCase):
    def ask(self, text, previous=""):
        return client.post(
            "/api/chat", json={"text": text, "previous": previous}
        ).json()

    def test_grounded(self):
        self.assertIn("Vijender", self.ask("Who founded Alumnx?")["answer"])
        self.assertIn("20,060", self.ask("Fees?", "Accelerator schedule")["answer"])
        self.assertIn(
            "1,25,000", self.ask("How much?", "Tell me about mentorship")["answer"]
        )
        self.assertIn(
            "do not guarantee", self.ask("Is placement guaranteed?")["answer"]
        )

    def test_missing(self):
        self.assertEqual(self.ask("What is the refund policy?")["topic"], "Unanswered")
        self.assertIn("disconnected", self.ask("Find AI engineer jobs")["answer"])

    def upload(self, data):
        return client.post(
            "/api/resume", content=data, headers={"x-compass-upload": "local"}
        )

    def test_docx(self):
        doc = Document()
        doc.add_paragraph("Python, JavaScript and FastAPI | user@example.com")
        buf = BytesIO()
        doc.save(buf)
        result = self.upload(buf.getvalue())
        self.assertEqual(result.json()["skills"], ["Python", "JavaScript", "FastAPI"])
        self.assertNotIn("example.com", result.text)
        self.assertEqual(self.upload(b"invalid").status_code, 422)

    def test_pdf(self):
        pdf = PdfWriter()
        page = pdf.add_blank_page(width=400, height=400)
        font = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/Helvetica"),
            }
        )
        page["/Resources"][NameObject("/Font")] = DictionaryObject(
            {NameObject("/F1"): font}
        )
        stream = DecodedStreamObject()
        stream.set_data(b"BT /F1 14 Tf 40 300 Td (Python and SQL) Tj ET")
        page[NameObject("/Contents")] = pdf._add_object(stream)
        out = BytesIO()
        pdf.write(out)
        self.assertEqual(
            self.upload(out.getvalue()).json()["skills"], ["Python", "SQL"]
        )

    def test_portal_fixture(self):
        jobs = [
            {"title": "Java", "url": "https://example.com/j"},
            {
                "title": "Python Engineer",
                "url": "https://example.com/p",
                "skills": ["SQL"],
            },
        ]
        answer = format_jobs({"jobs": jobs + jobs}, [], "Python, SQL")
        self.assertTrue(answer.startswith("Python Engineer"))
        self.assertEqual(answer.count("https://"), 2)

    def test_mcp_markdown(self):
        text = """Here are jobs
1. **Developer**
   Mode: office | Location: Pune | Experience: Fresher
   Apply: https://example.com/one

2. **ML Engineer** at Example
   Experience: 0-3 yrs | Location: Hyderabad | Skills: Python, SQL
   Apply: https://example.com/two"""
        result = format_jobs(None, [text], "Python, SQL")
        self.assertTrue(result.startswith("ML Engineer at Example"))
        self.assertIn("Matched terms: python, sql", result)
        self.assertIn("Location: Pune", result)
        self.assertEqual(result.count("https://"), 2)


class VoiceTests(unittest.TestCase):
    def post(self, body):
        return client.post(
            "/api/transcribe",
            content=body,
            headers={"x-compass-voice": "1", "Content-Type": "audio/wav"},
        )

    @patch.object(server, "model", "mock")
    @patch.object(server, "key", "mock")
    def test_invalid_voice(self):
        self.assertEqual(self.post(b"not wave audio").status_code, 422)
        self.assertEqual(self.post(bytes(2000001)).status_code, 413)

    @patch.object(server, "model", "mock")
    @patch.object(server, "key", "mock")
    def test_voice(self):
        import wave

        buf = BytesIO()
        with wave.open(buf, "wb") as dest:
            dest.setparams((1, 2, 16000, 0, "NONE", ""))
            dest.writeframes(b"\x01\x00" * 8000)
        with patch.object(
            server,
            "gemini",
            return_value={
                "answer": "Only remote",
                "input": 100,
                "output": 3,
                "cost": 0.001,
            },
        ) as mock:
            reply = self.post(buf.getvalue()).json()
            self.assertEqual(reply["text"], "Only remote")
            self.assertEqual(reply["input"], 100)
            mock.assert_awaited_once()
