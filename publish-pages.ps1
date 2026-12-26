$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Invoke-PagesGit {
    $result = & git @args
    if ($LASTEXITCODE) { throw "Git failed: $args" }
    return $result
}

npm.cmd run build
if ($LASTEXITCODE) { throw 'Vite build failed' }
foreach ($file in 'index.html', '.nojekyll', 'data/manifest.json', 'maps/earth.jpg') {
    if (!(Test-Path "dist/$file")) { throw "Missing build asset: $file" }
}

# Build a separate tree from dist only. Never switch or stage the user's working branch.
$gitDir = Invoke-PagesGit rev-parse --absolute-git-dir
$previous = Invoke-PagesGit ls-remote origin refs/heads/gh-pages
$parents = @()
if ($previous) {
    Invoke-PagesGit fetch origin gh-pages
    $parents = @('-p', (Invoke-PagesGit rev-parse FETCH_HEAD))
}
$oldIndex = $env:GIT_INDEX_FILE
$index = Join-Path $gitDir "pages-$([guid]::NewGuid()).index"
try {
    $env:GIT_INDEX_FILE = $index
    Push-Location dist
    try {
        Invoke-PagesGit "--git-dir=$gitDir" --work-tree=. -c core.autocrlf=false add -f -- .
        $tree = Invoke-PagesGit "--git-dir=$gitDir" --work-tree=. write-tree
    } finally { Pop-Location }
    $files = Invoke-PagesGit ls-tree -r --name-only $tree
    if ($files -notcontains 'index.html' -or ($files -notmatch '^(assets/|data/|maps/|index\.html$|favicon\.svg$|\.nojekyll$)')) {
        throw 'Unexpected files in the deployment tree'
    }
    $commit = Invoke-PagesGit commit-tree $tree @parents -m 'Publish Quakes dashboard'
    Invoke-PagesGit push origin "${commit}:refs/heads/gh-pages"
} finally {
    $env:GIT_INDEX_FILE = $oldIndex
    if (Test-Path -LiteralPath $index) { Remove-Item -LiteralPath $index }
}
