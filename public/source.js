document.getElementById('clone').textContent=`git clone ${location.origin}/source.git xcapital-market-integrity`;

try {
  const response=await fetch('/release.json');
  if(response.ok) {
    const {version,publicCommit,sha256}=await response.json();
    if(/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?$/.test(version) && /^[a-f0-9]{40}$/.test(publicCommit) && /^[a-f0-9]{64}$/.test(sha256)) {
      const details=document.getElementById('release-details');
      details.textContent=`Version          ${version}\nSource snapshot  ${publicCommit}\nZIP SHA-256      ${sha256}`; details.hidden=false;
    }
  }
} catch { /* The download and the manifest link remain available. */ }
