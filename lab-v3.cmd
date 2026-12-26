@echo off
setlocal
cd /d "%~dp0"
set "PATH=%CD%\venv\Scripts;%PATH%"
set "IPYTHONDIR=%CD%\venv\ipython"
set "JUPYTER_CONFIG_DIR=%CD%\venv\config"
set "JUPYTER_DATA_DIR=%CD%\venv\data"
set "JUPYTER_RUNTIME_DIR=%CD%\venv\runtime"
set "MPLCONFIGDIR=%CD%\venv\mpl"
set OMP_NUM_THREADS=4
if "%1"=="run" (
  venv\Scripts\python.exe -m nbconvert --execute --to notebook --inplace --ExecutePreprocessor.timeout=300 Earthquakes_V3.ipynb
) else (
  venv\Scripts\python.exe -m jupyterlab Earthquakes_V3.ipynb
)


