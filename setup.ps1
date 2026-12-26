$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:UV_CACHE_DIR="$PWD\venv\.cache"
$env:UV_PYTHON_INSTALL_DIR="$PWD\venv\python"
$env:UV_SYSTEM_CERTS="true"
uv python install 3.12.15 --no-bin
if ($LASTEXITCODE) { throw 'Python installation failed' }
uv venv venv --allow-existing --python 3.12.15 --managed-python
if ($LASTEXITCODE) { throw 'Environment creation failed' }
uv pip install --link-mode copy --python venv\Scripts\python.exe -r requirements.txt
if ($LASTEXITCODE) { throw 'Package installation failed' }
