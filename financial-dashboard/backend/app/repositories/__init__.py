"""数据访问层。

约束：
- 只有本层可以直接使用 SQLAlchemy 查询/会话；上层的 services 与 api
  不得出现 `db.query(...)`。
- 本层只做「取/存」，不做业务判断（不出 HTTPException、不算业务口径）。
- 返回 ORM 实体或标量，不组装 API 响应结构——响应结构属于 service/api。

这样做的目的：持久化实现（SQLite/ORM/将来的迁移）变化时，影响面被限制在
本包内，业务层不需要跟着改。
"""
