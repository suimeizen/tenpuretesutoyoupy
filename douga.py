from flask import Flask, render_template, request, jsonify, send_from_directory
import os
from werkzeug.utils import secure_filename
import json
from datetime import datetime
import requests

app = Flask(__name__)
app.config['UPLOAD_FOLDER'] = 'uploads'
app.config['MAX_CONTENT_LENGTH'] = 500 * 1024 * 1024  # 500MB
app.config['SECRET_KEY'] = 'your-secret-key-change-this'

ALLOWED_EXTENSIONS = {
    'video': {'mp4', 'avi', 'mov', 'mkv', 'webm'},
    'audio': {'mp3', 'wav', 'ogg', 'm4a', 'aac'},
    'image': {'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'}
}

os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs('projects', exist_ok=True)

def allowed_file(filename, file_type):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS.get(file_type, set())

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    
    file = request.files['file']
    file_type = request.form.get('type', 'video')
    
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
    
    if file and allowed_file(file.filename, file_type):
        filename = secure_filename(file.filename)
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S_')
        filename = timestamp + filename
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(filepath)
        
        return jsonify({
            'success': True,
            'filename': filename,
            'url': f'/uploads/{filename}'
        })
    
    return jsonify({'error': 'File type not allowed'}), 400

@app.route('/uploads/<filename>')
def uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/translate', methods=['POST'])
def translate_text():
    """
    テキストを複数言語に翻訳するエンドポイント
    リクエスト: {"text": "翻訳するテキスト", "sourceLang": "ja"}
    レスポンス: {"ja": "テキスト", "en": "Text", "zh": "文本", "ko": "텍스트"}
    """
    try:
        data = request.json
        text = data.get('text', '')
        source_lang = data.get('sourceLang', 'ja')
        
        if not text:
            return jsonify({'error': 'No text provided'}), 400
        
        print(f"🔄 翻訳リクエスト: '{text}' (言語: {source_lang})")
        
        target_langs = ['ja', 'en', 'zh', 'ko']
        translations = {}
        
        # LibreTranslate API の URL
        api_url = "https://libretranslate.com/translate"
        
        for target_lang in target_langs:
            if target_lang == source_lang:
                translations[target_lang] = text
                continue
            
            try:
                response = requests.post(
                    api_url,
                    json={
                        'q': text,
                        'source': source_lang,
                        'target': target_lang,
                        'format': 'text'
                    },
                    headers={'Content-Type': 'application/json'},
                    timeout=10
                )
                
                if response.status_code == 200:
                    result = response.json()
                    translations[target_lang] = result.get('translatedText', text)
                    print(f"  ✅ {target_lang}: {translations[target_lang]}")
                else:
                    print(f"  ⚠️ {target_lang} 翻訳失敗 (ステータス: {response.status_code})")
                    translations[target_lang] = f"{text} (翻訳失敗)"
                    
            except requests.exceptions.Timeout:
                print(f"  ⏱️ {target_lang} タイムアウト")
                translations[target_lang] = f"{text} (タイムアウト)"
            except Exception as e:
                print(f"  ❌ {target_lang} エラー: {e}")
                translations[target_lang] = f"{text} (エラー)"
        
        print(f"✅ 翻訳完了: {translations}")
        return jsonify(translations)
        
    except Exception as e:
        print(f"❌ 翻訳処理エラー: {e}")
        # フォールバック: すべての言語で元のテキストを返す
        fallback = {
            'ja': text if 'text' in locals() else 'エラー',
            'en': text if 'text' in locals() else 'Error',
            'zh': text if 'text' in locals() else '错误',
            'ko': text if 'text' in locals() else '오류'
        }
        return jsonify(fallback), 200

@app.route('/save_project', methods=['POST'])
def save_project():
    data = request.json
    project_name = data.get('name', 'untitled')
    project_file = f'projects/{project_name}.json'
    
    with open(project_file, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    
    return jsonify({'success': True, 'message': 'Project saved'})

@app.route('/load_project/<name>', methods=['GET'])
def load_project(name):
    project_file = f'projects/{name}.json'
    
    if os.path.exists(project_file):
        with open(project_file, 'r', encoding='utf-8') as f:
            data = json.load(f)
        return jsonify(data)
    
    return jsonify({'error': 'Project not found'}), 404

@app.route('/list_projects', methods=['GET'])
def list_projects():
    projects = []
    if os.path.exists('projects'):
        for filename in os.listdir('projects'):
            if filename.endswith('.json'):
                projects.append(filename[:-5])
    return jsonify({'projects': projects})

if __name__ == '__main__':
    print("=" * 50)
    print("動画編集ツールサーバー起動")
    print("=" * 50)
    print("ブラウザで以下のURLにアクセス:")
    print("http://localhost:5000")
    print("=" * 50)
    print("")
    print("📦 必要なパッケージ:")
    print("  pip install flask requests")
    print("=" * 50)
    app.run(debug=True, host='0.0.0.0', port=5000)