#!/bin/bash

# Exit on error
set -e

APP_NAME="Log-Viewer"
APP_DIR="src-tauri/target/release/bundle/macos"
APP_PATH="$APP_DIR/$APP_NAME.app"
ZIP_PATH="$APP_DIR/${APP_NAME}_internal.zip"

echo "🔨 Tauri 앱 빌드 중 (ad-hoc 서명 포함)..."
npm run tauri build

echo "📂 앱 번들 확인 중: $APP_PATH..."
if [ ! -d "$APP_PATH" ]; then
    echo "❌ 오류: 앱 번들을 찾을 수 없습니다: $APP_PATH"
    exit 1
fi

echo "✅ 서명 상태 확인 중..."
codesign -dv --verbose=2 "$APP_PATH" 2>&1 || true

echo "🗜️ 배포용 압축 중 (ditto 사용)..."
# 기존 zip 파일 삭제
rm -f "$ZIP_PATH"

# ditto를 사용하여 macOS 앱 번들을 올바르게 압축
# -c : 아카이브 생성
# -k : PKZip 형식
# --sequesterRsrc : 리소스 포크를 __MACOSX 폴더에 저장
# --keepParent : 상위 디렉토리 이름 유지
ditto -c -k --sequesterRsrc --keepParent "$APP_PATH" "$ZIP_PATH"

echo ""
echo "✅ 완료! 내부 배포용 빌드 준비됨:"
echo "   📦 $ZIP_PATH"
echo ""
echo "📋 사용 안내:"
echo "   1. zip 파일을 다른 Mac으로 전송"
echo "   2. 압축 해제"
echo "   3. '확인되지 않은 개발자' 경고 시 → 우클릭 → 열기"
