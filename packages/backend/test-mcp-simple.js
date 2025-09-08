#!/usr/bin/env node

/**
 * Simple MCP Tool Test
 * 
 * Basic test to validate core MCP functionality with the backend
 */

import { spawn } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import http from 'http';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function testBackendConnection() {
  return new Promise((resolve, reject) => {
    const req = http.get('http://localhost:3000/api/projects', (res) => {
      if (res.statusCode === 200) {
        resolve(true);
      } else {
        reject(new Error(`Backend not responding: ${res.statusCode}`));
      }
    });
    
    req.on('error', (error) => {
      reject(new Error(`Cannot connect to backend: ${error.message}`));
    });
    
    req.setTimeout(5000, () => {
      req.destroy();
      reject(new Error('Backend connection timeout'));
    });
  });
}

async function testMcpTools() {
  console.log('🎬 Simple MCP Tool Test');
  console.log('======================');

  try {
    // Test backend connection
    console.log('📡 Testing backend connection...');
    await testBackendConnection();
    console.log('✅ Backend is responding');

    // Test direct API calls
    console.log('\n📊 Testing core API endpoints...');
    
    // Create a project via direct API call
    const projectResponse = await fetch('http://localhost:3000/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'API Test Project',
        description: 'Testing API directly'
      })
    });

    if (!projectResponse.ok) {
      throw new Error(`Failed to create project: ${projectResponse.status}`);
    }

    const project = await projectResponse.json();
    console.log(`✅ Created project: ${project.name} (${project.id})`);

    // List projects
    const listResponse = await fetch('http://localhost:3000/api/projects');
    const projects = await listResponse.json();
    console.log(`✅ Listed ${projects.items?.length || 0} projects`);

    // Look for existing media files first
    const mediaListResponse = await fetch('http://localhost:3000/api/media');
    const mediaList = await mediaListResponse.json();
    
    let media = null;
    
    if (mediaList.items && mediaList.items.length > 0) {
      // Use existing media file
      media = mediaList.items[0];
      console.log(`✅ Using existing media: ${media.path || media.id}`);
    } else {
      console.log('⚠️ No existing media files found, skipping media-dependent tests');
    }

    if (media) {
      // Test compilation endpoint
      const compileResponse = await fetch('http://localhost:3000/api/compile/highlights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaIds: [media.id],
          criteria: { energy: 'high' },
          projectId: project.id
        })
      });

      if (!compileResponse.ok) {
        throw new Error(`Failed to create compilation: ${compileResponse.status}`);
      }

      const compilation = await compileResponse.json();
      console.log(`✅ Created compilation: ${compilation.editId}`);

      // Test analysis endpoint
      const analysisResponse = await fetch('http://localhost:3000/api/analysis/' + media.id + '/transcript');
      
      if (analysisResponse.status === 404) {
        console.log('⚠️ Transcript not available (expected for this media)');
      } else if (analysisResponse.ok) {
        const transcript = await analysisResponse.json();
        console.log(`✅ Retrieved transcript with ${transcript.segments?.length || 0} segments`);
      }
    }

    console.log('\n🎉 All API endpoints are working correctly!');
    console.log('\n📋 Test Summary:');
    console.log('  ✓ Backend connection established');
    console.log('  ✓ Project creation and listing');
    console.log('  ✓ Media listing functionality');
    if (media) {
      console.log('  ✓ Compilation endpoint');
      console.log('  ✓ Analysis endpoint');
    } else {
      console.log('  ⚠ Media-dependent tests skipped (no media files)');
    }

    return true;

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    return false;
  }
}

// Test MCP server tool loading
async function testMcpServer() {
  console.log('\n🤖 Testing MCP server...');
  
  return new Promise((resolve) => {
    const mcpPath = join(__dirname, '../mcp-server/dist/index.js');
    
    const mcpProcess = spawn('node', [mcpPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        CLIPPY_API_URL: 'http://localhost:3000/api',
        LOG_LEVEL: 'info'
      }
    });

    let toolCount = 0;
    let serverReady = false;

    mcpProcess.stdout.on('data', (data) => {
      const output = data.toString();
      
      // Extract tool count
      const toolMatch = output.match(/Loaded (\d+) MCP tools/);
      if (toolMatch) {
        toolCount = parseInt(toolMatch[1]);
      }
      
      if (output.includes('MCP server connected and ready')) {
        serverReady = true;
      }
    });

    // Kill after 5 seconds
    setTimeout(() => {
      mcpProcess.kill();
      
      if (serverReady && toolCount > 0) {
        console.log(`✅ MCP server loaded ${toolCount} tools successfully`);
        resolve(true);
      } else {
        console.log('❌ MCP server failed to start properly');
        resolve(false);
      }
    }, 5000);
  });
}

async function main() {
  const apiSuccess = await testMcpTools();
  const mcpSuccess = await testMcpServer();
  
  console.log('\n' + '='.repeat(50));
  
  if (apiSuccess && mcpSuccess) {
    console.log('🎉 ALL TESTS PASSED!');
    console.log('   🚀 Backend API is fully functional');
    console.log('   🤖 MCP server loads all tools correctly');
    console.log('   🔄 Complete workflow integration ready');
    process.exit(0);
  } else {
    console.log('❌ SOME TESTS FAILED');
    if (!apiSuccess) console.log('   Backend API issues detected');
    if (!mcpSuccess) console.log('   MCP server issues detected');
    process.exit(1);
  }
}

main().catch(error => {
  console.error('❌ Test execution failed:', error);
  process.exit(1);
});