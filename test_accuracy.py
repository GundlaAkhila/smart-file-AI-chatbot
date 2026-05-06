import requests
import time

BASE_URL = "http://127.0.0.1:5002"

def test_accuracy():
    # 1. Upload dummy.txt
    print("Uploading dummy.txt...")
    with open("dummy.txt", "rb") as f:
        files = {"file": ("dummy.txt", f)}
        res = requests.post(f"{BASE_URL}/upload", files=files)
        print(f"Upload Response: {res.json()}")

    # 2. Wait for indexing to complete
    print("Waiting for indexing...")
    for _ in range(30): # Wait up to 60 seconds
        status_res = requests.get(f"{BASE_URL}/status")
        status_data = status_res.json()
        print(f"Status: {status_data['status']}")
        if status_data['status'] == "ready":
            break
        if status_data['status'] == "error":
            print(f"Indexing Error: {status_data['error']}")
            return
        time.sleep(2)
    else:
        print("Timeout waiting for indexing.")
        return

    # 3. Ask a question
    query = "What is the assignment about?"
    print(f"Asking: {query}")
    res = requests.post(f"{BASE_URL}/chat", json={"message": query})
    # Handle potential unicode issues in terminal printing
    print(f"Chat Response: {res.text.encode('ascii', 'ignore').decode('ascii')}")

if __name__ == "__main__":
    test_accuracy()
