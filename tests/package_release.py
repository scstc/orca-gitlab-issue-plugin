"""Build a clean share ZIP and extract the exact bytes for Orca validation. No installation."""
from pathlib import Path
import hashlib
import json
import zipfile

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / 'orca-plugin.json').read_text(encoding='utf-8'))
# Orca requires SemVer. Use the fourth dotted field for the package build number.
version = manifest['version'].replace('+', '.', 1)
release = root / '.orca' / 'release'
release.mkdir(parents=True, exist_ok=True)
archive = release / f'gitlab-issues-labels-{version}.zip'
files = ['orca-plugin.json', 'README.md', 'src/panel.html', 'src/panel.css', 'src/panel.mjs', 'src/actions.mjs', 'src/model.mjs', 'src/gitlab.mjs', 'src/worker.mjs', 'src/updates.mjs']
folder = 'orca-gitlab-issue-plugin'
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for entry in files:
        z.write(root / entry, f'{folder}/{entry}')
with zipfile.ZipFile(archive) as z:
    assert set(z.namelist()) == {f'{folder}/{name}' for name in files}
    assert z.testzip() is None
    # Avoid stale files from a previous verification: each exact archive gets its own root.
    identity = hashlib.sha256(archive.read_bytes()).hexdigest()
    dest = release / f'check-{identity[:12]}'
    z.extractall(dest)
    for entry in files:
        assert (dest / folder / entry).read_bytes() == (root / entry).read_bytes()
    assert len([p for p in (dest/folder).rglob('*') if p.is_file()]) == len(files)
print(json.dumps({'zip': str(archive), 'sha256': identity, 'verify_folder': str(dest/folder), 'file_count': len(files)}, ensure_ascii=False))
