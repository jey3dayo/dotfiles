@echo off
setlocal

if not defined GLIMMER_LLAMA_SERVER set "GLIMMER_LLAMA_SERVER=%LOCALAPPDATA%\llama.cpp\llama-server.exe"
if not defined GLIMMER_MODEL_DIR set "GLIMMER_MODEL_DIR=%USERPROFILE%\models"
if not defined GLIMMER_LLAMA_HOST set "GLIMMER_LLAMA_HOST=127.0.0.1"
if not defined GLIMMER_LLAMA_PORT set "GLIMMER_LLAMA_PORT=10101"

if not defined GLIMMER_MODEL_PATH (
  for %%F in ("%GLIMMER_MODEL_DIR%\*IQ3_XXS*.gguf") do (
    if not defined GLIMMER_MODEL_PATH set "GLIMMER_MODEL_PATH=%%~fF"
  )
)

if not exist "%GLIMMER_LLAMA_SERVER%" (
  echo start-glimmer-128k: llama-server.exe not found: %GLIMMER_LLAMA_SERVER% 1>&2
  exit /b 1
)

if not defined GLIMMER_MODEL_PATH (
  echo start-glimmer-128k: model not found under %GLIMMER_MODEL_DIR% 1>&2
  exit /b 1
)

if not exist "%GLIMMER_MODEL_PATH%" (
  echo start-glimmer-128k: model not found: %GLIMMER_MODEL_PATH% 1>&2
  exit /b 1
)

"%GLIMMER_LLAMA_SERVER%" ^
  -m "%GLIMMER_MODEL_PATH%" ^
  --host "%GLIMMER_LLAMA_HOST%" ^
  --port "%GLIMMER_LLAMA_PORT%" ^
  -c 131072 ^
  -ctk q8_0 ^
  -ctv q8_0 ^
  --flash-attn on ^
  -ngl all ^
  -np 1 ^
  --fit off ^
  %*
