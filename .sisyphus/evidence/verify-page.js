// Simple page verification script using fetch
const url = 'http://localhost:4173';

async function verify() {
  try {
    const response = await fetch(url);
    const html = await response.text();
    
    console.log('=== PAGE VERIFICATION RESULTS ===');
    console.log(`HTTP Status: ${response.status}`);
    console.log(`Content-Type: ${response.headers.get('content-type')}`);
    console.log(`HTML Length: ${html.length} bytes`);
    
    // Check for critical elements
    const hasDoctype = html.includes('<!doctype html>');
    const hasAppDiv = html.includes('<div id="app">');
    const hasJsScript = html.includes('.js');
    const hasCssLink = html.includes('.css');
    
    console.log('\n=== CONTENT CHECKS ===');
    console.log(`Has DOCTYPE: ${hasDoctype}`);
    console.log(`Has #app div: ${hasAppDiv}`);
    console.log(`Has JS script: ${hasJsScript}`);
    console.log(`Has CSS link: ${hasCssLink}`);
    
    // Extract script and css paths
    const jsMatch = html.match(/src="([^"]+\.js)"/);
    const cssMatch = html.match(/href="([^"]+\.css)"/);
    
    if (jsMatch) {
      const jsUrl = new URL(jsMatch[1], url).href;
      const jsResponse = await fetch(jsUrl);
      console.log(`\nJS Asset (${jsMatch[1]}): ${jsResponse.status}`);
    }
    
    if (cssMatch) {
      const cssUrl = new URL(cssMatch[1], url).href;
      const cssResponse = await fetch(cssUrl);
      console.log(`CSS Asset (${cssMatch[1]}): ${cssResponse.status}`);
    }
    
    console.log('\n=== VERDICT ===');
    if (response.status === 200 && hasDoctype && hasAppDiv && hasJsScript && hasCssLink) {
      console.log('✓ Page structure is valid and all critical elements present');
      console.log('✓ Server is responding correctly');
      process.exit(0);
    } else {
      console.log('✗ Page validation failed');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

verify();
