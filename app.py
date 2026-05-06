from flask import Flask, render_template, request, jsonify
import os
import threading

print("Loading AI components... Please wait (this can take up to 30 seconds).")
from utils import process_file, chat_with_ai
print("AI components loaded successfully!")

app = Flask(__name__)

UPLOAD_FOLDER = "uploaded_files"
if not os.path.exists(UPLOAD_FOLDER):
    os.mkdir(UPLOAD_FOLDER)

db_dir = None          # path to the current vector database folder
index_status = "idle"   # "idle" | "indexing" | "ready" | "error"
index_error  = ""


def run_indexing(filepath):
    """Run embedding/indexing in a background thread."""
    global db_dir, index_status, index_error
    try:
        index_status = "indexing"
        
        # Clear old reference
        db_dir = None
        
        new_db_dir = process_file(filepath)
        db_dir = new_db_dir
        index_status = "ready"
        print(f"INFO: Indexing complete. DB located at: {db_dir}")
    except Exception as e:
        index_status = "error"
        index_error = str(e)
        print(f"ERROR: Indexing failed: {e}")


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/upload", methods=["POST"])
def upload():
    global index_status, index_error
    try:
        file = request.files.get("file")
        if not file or file.filename == "":
            return jsonify({"error": "No file provided"}), 400

        filepath = os.path.join(UPLOAD_FOLDER, file.filename)
        file.save(filepath)
        index_error = ""

        # Start indexing in the background so the request returns immediately
        t = threading.Thread(target=run_indexing, args=(filepath,), daemon=True)
        t.start()

        return jsonify({"message": f"File '{file.filename}' received. Indexing started…"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/status", methods=["GET"])
def status():
    """Frontend polls this to know when indexing is done."""
    return jsonify({
        "status": index_status,   # "idle" | "indexing" | "ready" | "error"
        "error":  index_error
    })


@app.route("/clear", methods=["POST"])
def clear():
    global db_dir, index_status, index_error
    db_dir = None
    index_status = "idle"
    index_error  = ""
    

        
    return jsonify({"message": "Document index cleared. Now in general knowledge mode."})





@app.route("/chat", methods=["POST"])
def chat():
    global db_dir, index_status
    try:
        data = request.json
        if not data or "message" not in data:
            return jsonify({"error": "No message provided"}), 400

        query = data["message"]
        print(f"INFO: Chat request: {query}")

        # If still indexing, warn the user
        if index_status == "indexing":
            return jsonify({"reply": "⏳ Document is still being indexed, please wait a moment then try again."})

        response = chat_with_ai(query, db_dir)
        


        print("INFO: Response sent and saved to history.")
        return jsonify({"reply": response})
    except Exception as e:
        print(f"ERROR in /chat: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    # threaded=True lets Flask handle multiple requests concurrently
    app.run(debug=True, use_reloader=False, port=5002, threaded=True)