# 大肥鱼 - Android 构建指南

## 项目结构
```
desktop-pet-mobile/
├── index.html          # Web 应用入口
├── src/                # 前端资源
├── www/                # Capacitor Web 资源（自动同步）
├── android/            # Android 原生项目（已生成）
├── capacitor.config.json
└── package.json
```

## 前置要求

### 方式一：使用 Android Studio（推荐，最简单）
1. 下载安装 [Android Studio](https://developer.android.com/studio)
2. 打开 Android Studio，选择 "Open an Existing Project"
3. 选择 `desktop-pet-mobile/android` 文件夹
4. Android Studio 会自动下载 Gradle 和依赖
5. 点击 "Run" 或 "Build APK"

### 方式二：命令行构建（需要 Java + Android SDK）
```bash
# 1. 安装 Java JDK 11 或 17
# 2. 安装 Android SDK，设置 ANDROID_HOME 环境变量
# 3. 进入 android 目录
cd android

# 4. 执行构建
./gradlew assembleDebug   # Mac/Linux
gradlew.bat assembleDebug # Windows

# 5. APK 输出在 android/app/build/outputs/apk/debug/app-debug.apk
```

## 应用信息
- **应用名称**: 大肥鱼
- **包名**: com.dafeiyu.pet
- **版本**: 1.0.0

## 注意事项
- 当前构建的是 **Debug APK**，可直接安装测试
- 如果要发布到应用商店，需要生成 **Release APK** 并签名
- 首次构建需要下载 Gradle 和依赖，可能需要较长时间和网络

## 快速体验（无需打包）
直接手机浏览器打开 `index.html`，然后：
- Chrome: 菜单 → "添加到主屏幕"
- 即可像原生应用一样使用，支持离线运行
