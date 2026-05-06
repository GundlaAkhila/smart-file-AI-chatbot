import requests
import json

BASE = "http://127.0.0.1:5002"

def ask(question, label=""):
    print(f"\n{'='*60}")
    print(f"TEST: {label}")
    print(f"Q: {question}")
    res = requests.post(f"{BASE}/chat", json={"message": question}, timeout=60)
    data = res.json()
    reply = data.get("reply", data.get("error", "NO REPLY"))
    print(f"A: {reply}")

# ── Test 1: General knowledge (no file uploaded) ──
ask("What is the capital of France?", "General knowledge - capital city")
ask("Who invented the telephone?", "General knowledge - history")
ask("What is 2 + 2?", "General knowledge - math")

# ── Test 2: Upload dummy.txt then ask both kinds of questions ──
print(f"\n{'='*60}")
print("Uploading dummy.txt...")
with open("dummy.txt", "rb") as f:
    res = requests.post(f"{BASE}/upload", files={"file": ("dummy.txt", f)}, timeout=60)
    print(f"Upload: {res.json()}")

# Document question — should use context
ask("What is the assignment about?", "Document-specific question")
# General question — should NOT use irrelevant document context
ask("What is the capital of France?", "General question AFTER file upload (should still answer correctly)")
ask("Who is Narendra Modi?", "General question - person")
