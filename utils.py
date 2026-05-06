import ollama
import os
from langchain_community.document_loaders import PyPDFLoader, TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import HuggingFaceEmbeddings
import gc

# Load embedding model once at the top level to save memory
print("DEBUG: Loading embedding model...")
embedding_model = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
print("DEBUG: Embedding model loaded.")

def process_file(filepath):
    import shutil
    import time
    
    # Generate a unique directory name to avoid Windows file locks
    db_dir = f"chroma_db_{int(time.time())}"
    
    if filepath.endswith(".pdf"):
        loader = PyPDFLoader(filepath)
    else:
        loader = TextLoader(filepath)

    documents = loader.load()

    # Adjusted splitter for all-MiniLM-L6-v2 (which has a 256 token limit)
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=600,  
        chunk_overlap=100
    )
    chunks = splitter.split_documents(documents)

    vectordb = Chroma.from_documents(
        chunks,
        embedding_model,
        persist_directory=db_dir
    )

    return db_dir


def chat_with_ai(query, db_dir):
    context = ""

    if db_dir and os.path.exists(db_dir):
        # Use the global embedding model instead of reloading it
        vectordb = Chroma(persist_directory=db_dir, embedding_function=embedding_model)
        # Balanced k=6 for good context without overloading the model
        docs = vectordb.similarity_search(query, k=6)
        context = "\n".join([d.page_content for d in docs])

    # Simplified prompt for tinyllama to avoid instruction repetition
    if context:
        prompt = f"""Use the following context to answer the question.
Context:
{context}

Question: {query}

Instructions: Provide a clear answer based on the context. If not in context, say you don't know.

Answer:
"""
    else:
        prompt = f"""Question: {query}
Answer:
"""

    print(f"DEBUG: Calling Ollama with model tinyllama")
    try:
        response = ollama.chat(
            model="tinyllama",
            messages=[{"role": "user", "content": prompt}],
            options={
                "temperature": 0.4,   # Balanced temperature
                "num_predict": 600    # Sufficient for medium answers
            }
        )
        return response["message"]["content"].strip()
    except Exception as e:
        print(f"ERROR: Ollama call failed: {e}")
        return "I'm sorry, I encountered an error while generating the answer. Please try again."