# 📊 Log Viewer

**실시간 로그 모니터링 데스크톱 애플리케이션**

Tauri + React + TypeScript로 구축된 강력하고 현대적인 로그 뷰어입니다. VS Code 스타일의 UI와 함께 실시간 로그 테일링, 키워드 하이라이팅, 로그 레벨 색상화 등의 기능을 제공합니다.

## ✨ 주요 기능

### 🔄 실시간 로그 모니터링
- **Tail -f 스타일**: 파일 변경 사항을 실시간으로 감지하고 표시
- **자동 스크롤**: 새 로그가 추가되면 자동으로 하단으로 이동
- **대용량 파일 지원**: 가상화된 스크롤로 대용량 로그 파일도 부드럽게 처리 (최대 100,000줄)

### 🎨 시각화 & 하이라이팅
- **로그 레벨 색상화**: ERROR, WARN, INFO, DEBUG, TRACE 등 자동 색상 표시
- **커스텀 키워드 하이라이팅**: 원하는 키워드에 대한 사용자 정의 색상 규칙
- **ANSI 코드 지원**: 터미널 색상 코드 자동 파싱 및 렌더링
- **다크/라이트 모드**: VS Code 스타일의 테마 전환

### 📑 탭 기반 인터페이스
- **멀티 파일**: 여러 로그 파일을 탭으로 동시에 모니터링
- **새 로그 배지**: 비활성 탭에서 새로운 로그 개수 표시
- **최근 파일 기록**: 자주 사용하는 파일 빠른 접근
- **파일 필터링**: `.log`, `.txt`, `.out`, `.err` 파일 지원

### 🔍 강력한 검색 기능
- **로그 레벨 필터**: ERROR, WARN, INFO, DEBUG, TRACE 레벨별 필터링 (체크박스)
- **검색 하이라이트**: 검색어를 노란색으로 강조 표시 (모든 로그 유지)
- **정규식 검색**: Regex 토글로 정규표현식 지원
- **전역 검색**: 열린 모든 탭에서 동시 검색 (`⌘+Shift+F`)
- **검색 결과 카운터**: 일치하는 결과 개수 표시

### 🖱️ 로그 라인 상호작용
- **클릭하여 복사**: 로그 라인 클릭 시 자동 복사
- **우클릭 메뉴**: Copy, Bookmark, Highlight 옵션
- **북마크**: 중요한 라인에 북마크 표시 (파란색 점)

### 📐 디스플레이 설정
- **폰트 크기**: 10px ~ 24px 조절 가능
- **줄 간격**: Compact / Comfortable 모드
- **특정 줄로 이동**: `Ctrl+G`로 라인 번호 직접 입력

## 🛠️ 기술 스택

| 영역 | 기술 |
|------|------|
| **프레임워크** | [Tauri 2.0](https://tauri.app/) |
| **프론트엔드** | React 19, TypeScript |
| **스타일링** | TailwindCSS 4 |
| **상태 관리** | Zustand (with persist) |
| **가상화** | react-virtuoso |
| **백엔드** | Rust |
| **파일 감시** | tokio + polling |

## ⌨️ 키보드 단축키

> 앱 내에서는 운영체제에 맞는 단축키가 자동으로 표시됩니다 (macOS: ⌘, Windows/Linux: Ctrl)

| 단축키 (Mac / Win) | 동작 |
|-------------------|------|
| `⌘+O` / `Ctrl+O` | 파일 열기 |
| `⌘+F` / `Ctrl+F` | 검색창 포커스 |
| `⌘+Shift+F` / `Ctrl+Shift+F` | 전역 검색 (모든 탭) |
| `⌘+W` / `Ctrl+W` | 현재 탭 닫기 |
| `Ctrl+Tab` | 다음 탭으로 전환 |
| `⌘+G` / `Ctrl+G` | 특정 줄로 이동 |
| `Escape` | 검색 취소 및 팝업 닫기 |

## 📦 설치 및 실행

### 사전 요구사항

- [Node.js](https://nodejs.org/) (v18 이상)
- [Rust](https://www.rust-lang.org/tools/install)
- [pnpm](https://pnpm.io/) 또는 npm

### 개발 환경 실행

```bash
# 의존성 설치
npm install

# 개발 서버 실행 (Tauri + Vite)
npm run tauri dev
```

### 프로덕션 빌드

```bash
# 앱 빌드
npm run tauri build
```

### 빌드 결과물

빌드된 앱은 `src-tauri/target/release/bundle/` 디렉토리에 생성됩니다:

| 플랫폼 | 파일 형식 | 경로 |
|--------|----------|------|
| **macOS** | `.dmg` (설치 이미지) | `bundle/dmg/Log-Viewer_x.x.x_aarch64.dmg` |
| **macOS** | `.app` (앱 번들) | `bundle/macos/Log-Viewer.app` |
| **Windows** | `.msi` (MSI 설치) | `bundle/msi/Log-Viewer_x.x.x_x64.msi` |
| **Windows** | `.exe` (NSIS 설치) | `bundle/nsis/Log-Viewer_x.x.x_x64-setup.exe` |

### 크로스 플랫폼 빌드 참고

- **macOS에서 빌드**: `.dmg`, `.app` 생성 가능
- **Windows에서 빌드**: `.msi`, `.exe` 생성 가능
- 크로스 컴파일은 Tauri에서 직접 지원하지 않으므로, 각 플랫폼에서 빌드해야 합니다.

### ⚠️ macOS 실행 시 주의사항

Tauri로 빌드된 앱은 서명되지 않은 경우, macOS 보안 설정에 의해 실행이 차단될 수 있습니다.

1. 앱 실행 시 "개발자를 확인할 수 없기 때문에 열 수 없습니다" 경고가 뜹니다.
2. **시스템 설정 > 개인정보 보호 및 보안**으로 이동합니다.
3. 보안 설정 하단에 "확인된 개발자가 등록한 응용 프로그램이 아니지만..." 메시지 옆의 **[확인 없이 열기]** 버튼을 클릭합니다.
4. 다시 앱을 실행하고 열기를 확인하면 정상적으로 실행됩니다.

## 📁 프로젝트 구조

```
log-viewer-app/
├── src/                      # React 프론트엔드
│   ├── App.tsx               # 메인 애플리케이션
│   ├── store.ts              # Zustand 상태 관리
│   ├── components/
│   │   ├── MenuBar.tsx       # 상단 메뉴바
│   │   ├── HighlightSettings.tsx  # 하이라이트 설정 모달
│   │   ├── LogLevelSettings.tsx   # 로그 레벨 색상 설정
│   │   ├── GoToLineModal.tsx      # 줄 이동 모달
│   │   └── ContextMenu.tsx        # 우클릭 컨텍스트 메뉴
│   └── index.css             # TailwindCSS 스타일
├── src-tauri/                # Rust 백엔드
│   ├── src/
│   │   ├── main.rs           # 진입점
│   │   └── lib.rs            # 핵심 로직 (파일 읽기, 테일링)
│   ├── Cargo.toml            # Rust 의존성
│   └── tauri.conf.json       # Tauri 설정
├── package.json
└── vite.config.ts
```

## 🎯 사용 방법

1. **파일 열기**: 
   - `File > Open File...` 또는 탭바의 `+` 버튼 클릭
   - 파일을 앱 창에 드래그 앤 드롭

2. **모니터링**: 파일이 열리면 자동으로 실시간 모니터링 시작

3. **검색**: 
   - 상단 검색창에서 로그 필터링
   - 정규식 버튼(Regex)으로 정규표현식 모드 전환
   - 필터/하이라이트 모드 토글

4. **설정**:
   - `View > Log Level Colors...`: 로그 레벨별 색상 커스터마이징
   - `View > Highlight Rules...`: 특정 키워드 하이라이팅 규칙 설정
   - `View > Line Spacing`: 줄 간격 조절

5. **테마 변경**: `View > Switch to Light/Dark Mode`

6. **로그 라인 상호작용**:
   - 로그 라인 클릭 → 복사
   - 우클릭 → 컨텍스트 메뉴 (Copy, Bookmark, Highlight)

## 🔧 설정 저장

모든 설정(테마, 하이라이트 규칙, 로그 레벨 색상, 폰트 크기, 줄 간격, 최근 파일)은 로컬 스토리지에 자동 저장되어 앱 재시작 후에도 유지됩니다.

## 📝 지원 파일 형식

- `.log` - 일반 로그 파일
- `.txt` - 텍스트 파일
- `.out` - 출력 파일
- `.err` - 에러 로그 파일

## 🙏 라이선스

MIT License

## 🤝 기여

버그 리포트, 기능 제안, PR을 환영합니다!
