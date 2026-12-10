import os
import sys

# 把 backend 目录加入 sys.path，使 `app.*` 可导入
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
