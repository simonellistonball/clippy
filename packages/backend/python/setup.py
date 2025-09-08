#!/usr/bin/env python3
"""
Setup script for Clippy Python workers
"""

import os
import sys
import subprocess
import venv
from pathlib import Path

def create_venv(venv_path: Path):
    """Create Python virtual environment"""
    print(f"Creating virtual environment at {venv_path}")
    venv.create(venv_path, with_pip=True)

def install_requirements(venv_path: Path):
    """Install Python requirements"""
    pip_path = venv_path / "bin" / "pip" if sys.platform != "win32" else venv_path / "Scripts" / "pip.exe"
    requirements_path = Path(__file__).parent / "requirements.txt"
    
    print("Installing Python dependencies...")
    cmd = [str(pip_path), "install", "-r", str(requirements_path)]
    result = subprocess.run(cmd, capture_output=True, text=True)
    
    if result.returncode != 0:
        print(f"Error installing requirements: {result.stderr}")
        return False
    
    print("Dependencies installed successfully")
    return True

def check_python_version():
    """Check Python version compatibility"""
    if sys.version_info < (3, 8):
        print("Error: Python 3.8 or higher is required")
        return False
    return True

def main():
    """Main setup function"""
    if not check_python_version():
        sys.exit(1)
    
    # Setup paths
    script_dir = Path(__file__).parent
    venv_path = script_dir / "venv"
    
    # Create virtual environment if it doesn't exist
    if not venv_path.exists():
        create_venv(venv_path)
    
    # Install requirements
    if not install_requirements(venv_path):
        sys.exit(1)
    
    print("\nSetup completed successfully!")
    print("\nTo start the speaker analysis worker:")
    if sys.platform != "win32":
        print(f"  source {venv_path}/bin/activate")
        print(f"  python {script_dir}/workers/speaker_analysis_worker.py")
    else:
        print(f"  {venv_path}\\Scripts\\activate.bat")
        print(f"  python {script_dir}\\workers\\speaker_analysis_worker.py")
    
    print("\nOr run with docker:")
    print("  docker-compose up python-workers")

if __name__ == "__main__":
    main()