#!/bin/bash

# Google Jobs Scraper - Quick Setup Script
# This script automates the setup process described in the README

set -e  # Exit on any error

echo "🚀 Starting Google Jobs Scraper setup..."
echo

# Check if UV is installed
if ! command -v uv &> /dev/null; then
    echo "❌ UV package manager is not installed."
    echo "Please install UV first: https://docs.astral.sh/uv/"
    echo "Run: curl -LsSf https://astral.sh/uv/install.sh | sh"
    exit 1
fi

echo "✅ UV package manager found"

# Function to prompt for input with default value
prompt_with_default() {
    local prompt="$1"
    local default="$2"
    local result
    
    if [ -n "$default" ]; then
        read -p "$prompt [$default]: " result
        echo "${result:-$default}"
    else
        read -p "$prompt: " result
        echo "$result"
    fi
}

# Function to prompt for yes/no with default
prompt_yes_no() {
    local prompt="$1"
    local default="$2"
    local result
    
    while true; do
        if [ "$default" = "y" ]; then
            read -p "$prompt [Y/n]: " result
            result="${result:-y}"
        else
            read -p "$prompt [y/N]: " result
            result="${result:-n}"
        fi
        
        case "$result" in
            [Yy]* ) echo "y"; break;;
            [Nn]* ) echo "n"; break;;
            * ) echo "Please answer yes or no.";;
        esac
    done
}

# Install Python dependencies
echo "📦 Installing Python dependencies..."
uv sync

# Install Playwright browsers
echo "🌐 Installing Playwright browsers..."
uv run playwright install

# Create environment file
echo "📝 Setting up environment configuration..."
if [ ! -f ".env" ]; then
    if [ -f "example.env" ]; then
        cp example.env .env
        echo "✅ Created .env from example.env"
    else
        echo "⚠️  example.env not found, creating basic .env"
        cat > .env << 'EOF'
JOBS_PER_TAB=50
MAX_TABS=1
DEBUG_MODE_ON=1
PORT=8000
EOF
    fi
else
    echo "✅ .env already exists"
fi

# Create private_config directory
echo "📁 Creating private_config directory..."
mkdir -p private_config

# Interactive proxy configuration
echo
echo "🔧 Proxy Configuration"
echo "The scraper requires proxy settings to avoid being blocked by websites."

if [ ! -f "private_config/proxy_config.json" ]; then
    configure_proxy=$(prompt_yes_no "Would you like to configure proxy settings now?" "y")
    
    if [ "$configure_proxy" = "y" ]; then
        echo
        echo "Please provide your proxy details:"
        proxy_url=$(prompt_with_default "Proxy URL (e.g., https://proxy.example.com)" "")
        proxy_port=$(prompt_with_default "Proxy Port" "8080")
        proxy_username=$(prompt_with_default "Proxy Username" "")
        
        # Prompt for password without echoing
        echo -n "Proxy Password: "
        read -s proxy_password
        echo
        
        # Create proxy config with provided details
        cat > private_config/proxy_config.json << EOF
{
  "profiles": [
    {
      "url": "${proxy_url}:${proxy_port}",
      "username": "${proxy_username}",
      "password": "${proxy_password}"
    }
  ]
}
EOF
        echo "✅ Proxy configuration saved to private_config/proxy_config.json"
    else
        # Create template file
        cat > private_config/proxy_config.json << 'EOF'
{
  "profiles": [
    {
      "url": "https://your-proxy-url-here:port",
      "username": "your-username-here",
      "password": "your-password-here"
    }
  ]
}
EOF
        echo "📋 Created template proxy_config.json - please edit it with your proxy settings"
    fi
else
    echo "✅ proxy_config.json already exists"
fi

# Create user_agents.json if it doesn't exist
if [ ! -f "private_config/user_agents.json" ]; then
    echo "🔧 Creating user_agents.json with default user agents..."
    cat > private_config/user_agents.json << 'EOF'
[
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:142.0) Gecko/20100101 Firefox/142.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/135.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36 Edg/139.0.0.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
]

EOF
else
    echo "✅ user_agents.json already exists"
fi

echo
echo "🎉 Setup completed successfully!"
echo

# Only offer to start server if not called from parent script
if [ "${CALLED_FROM_MAIN_SETUP:-}" != "1" ]; then
    # Check if proxy was configured and offer to run the server
    if [ -f "private_config/proxy_config.json" ]; then
        # Check if proxy config has real values (not template)
        if grep -q "your-proxy-url-here" private_config/proxy_config.json; then
            echo "⚠️  Proxy configuration still contains template values."
            echo "   Please edit private_config/proxy_config.json before running the server."
            echo
            run_server="n"
        else
            echo "✅ Proxy configuration appears to be set up."
            run_server=$(prompt_yes_no "Would you like to start the server now?" "y")
        fi
    else
        run_server="n"
    fi

    if [ "$run_server" = "y" ]; then
        echo
        echo "🚀 Starting the server..."
        echo "🔗 Server will be available at: http://127.0.0.1:8000"
        echo "Press Ctrl+C to stop the server"
        echo
        uv run python src/server.py
    else
        echo "📝 To start the server later, run:"
        echo "   uv run python src/server.py"
        echo
        echo "🔗 The server will run on http://127.0.0.1:8000"
        echo "   (Changed from port 5000 to avoid macOS AirPlay conflicts)"
        echo
        echo "🔧 You can also set a custom port: PORT=9000 uv run python src/server.py"
        
        if grep -q "your-proxy-url-here" private_config/proxy_config.json 2>/dev/null; then
            echo
            echo "⚠️  Don't forget to edit private_config/proxy_config.json with your real proxy settings!"
        fi
    fi
    echo
fi
