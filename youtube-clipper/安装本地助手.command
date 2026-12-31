#!/bin/zsh
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "${0:A:h}"
python3 native/install.py
result=$?
printf '\n按回车关闭此窗口…'
read reply
exit $result
