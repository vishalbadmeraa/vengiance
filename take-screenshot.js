const http = require('http');
const { execSync } = require('child_process');
const fs = require('fs');

// Check if server is running
http.get('http://localhost:3000', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    console.log('Server responding, length:', data.length);
    
    // Try Edge headless with different flags
    const screenshotPath = 'C:\\Users\\OM\\Desktop\\Website\\vritta-site\\vengiance\\preview-v4.png';
    const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
    
    // Kill any existing Edge processes
    try { execSync('taskkill /f /im msedge.exe 2>nul', { stdio: 'ignore' }); } catch (e) { /* non-fatal */ }
    
    setTimeout(() => {
      try {
        // Use Edge with virtual display driver approach
        const cmd = `"${edgePath}" --headless --no-sandbox --disable-gpu --disable-software-rasterizer --screenshot="${screenshotPath}" --window-size=1920,1080 http://localhost:3000`;
        console.log('Running:', cmd);
        execSync(cmd, { timeout: 15000, stdio: 'pipe' });
      } catch(e) {
        console.log('Edge error:', e.message?.substring(0, 200));
      }
      
      // Wait and check
      setTimeout(() => {
        if (fs.existsSync(screenshotPath)) {
          const stats = fs.statSync(screenshotPath);
          console.log('Screenshot saved:', stats.size, 'bytes');
        } else {
          console.log('No screenshot created');
          // Try alternative: use PowerShell to take screenshot
          try {
            const psScript = `
              Add-Type -AssemblyName System.Windows.Forms
              Add-Type -AssemblyName System.Drawing
              Start-Process "${edgePath}" -ArgumentList "--new-window http://localhost:3000" -WindowStyle Maximized
              Start-Sleep -Seconds 5
              $screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
              $bitmap = New-Object System.Drawing.Bitmap($screen.Width, $screen.Height)
              $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
              $graphics.CopyFromScreen($screen.Location, [System.Drawing.Point]::Empty, $screen.Size)
              $bitmap.Save("${screenshotPath}")
              $graphics.Dispose()
              $bitmap.Dispose()
            `;
            // Don't actually run this in headless - it needs a desktop
            console.log('Desktop screenshot not available in headless mode');
          } catch (e2) { /* non-fatal */ }
        }
      }, 3000);
    }, 1000);
  });
}).on('error', (e) => {
  console.log('Server not responding:', e.message);
});
