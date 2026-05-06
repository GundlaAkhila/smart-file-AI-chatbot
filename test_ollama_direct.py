import ollama
try:
    print("Testing tinyllama...")
    response = ollama.chat(model='tinyllama', messages=[{'role': 'user', 'content': 'Say hello'}])
    print("Response:", response['message']['content'])
except Exception as e:
    print("Error:", e)
