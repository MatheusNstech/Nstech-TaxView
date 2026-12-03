"""Controle de fechamento mensal — liberação empresa × etapa."""

from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from supabase import Client

from app.core.auth import (
    AuthUser,
    get_db_client,
    require_controle_fechamento,
    require_controle_fechamento_writer,
)
from app.services.db import fetch_all

router = APIRouter(prefix="/controle-fechamento", tags=["controle-fechamento"])

TABLE = "controle_fechamento_status"

EtapaId = Literal[
    "faturamento",
    "apuracao",
    "provisao",
    "piscofins",
    "cprb",
    "rec_fin_piscofins",
    "irpj_csll",
    "apuracao_importacao",
]
ETAPAS: frozenset[str] = frozenset(
    {
        "faturamento",
        "apuracao",
        "provisao",
        "piscofins",
        "cprb",
        "rec_fin_piscofins",
        "irpj_csll",
        "apuracao_importacao",
    }
)

# CPRB só se aplica a estas empresas (nome de exibição).
EMPRESAS_CPRB: frozenset[str] = frozenset(
    {
        "ATS",
        "BGM",
        "BSOFT",
        "DATAMEX",
        "FUSION",
        "HIVELOG",
        "KMM",
        "NSTECH GR",
        "TRIZY",
    }
)


def _assert_etapa_empresa(etapa: str, empresa: str) -> None:
    if etapa == "cprb" and empresa.strip() not in EMPRESAS_CPRB:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"CPRB não se aplica à empresa {empresa}",
        )


class ControleFechamentoItemOut(BaseModel):
    id: UUID | None = None
    competencia: date
    etapa: EtapaId
    empresa_slug: str
    empresa: str
    liberado: bool = False
    obs: str = ""
    updated_by: UUID | None = None
    updated_by_nome: str | None = None
    updated_at: datetime | None = None


class ControleFechamentoItemUpsert(BaseModel):
    competencia: date
    etapa: EtapaId
    empresa_slug: str = Field(min_length=1, max_length=120)
    empresa: str = Field(min_length=1, max_length=120)
    liberado: bool
    obs: str = Field(default="", max_length=500)


class LiberarLoteBody(BaseModel):
    competencia: date
    items: list[ControleFechamentoItemUpsert] = Field(min_length=1, max_length=280)


class DesfazerBody(BaseModel):
    items: list[ControleFechamentoItemUpsert] = Field(min_length=1, max_length=280)


def _parse_competencia(value: str) -> date:
    text = (value or "").strip()
    try:
        if len(text) == 7 and text[4] == "-":
            y, m = text.split("-")
            return date(int(y), int(m), 1)
        parsed = date.fromisoformat(text)
        return parsed.replace(day=1)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Competência inválida (use YYYY-MM ou YYYY-MM-01)",
        ) from exc


def _row_out(row: dict[str, Any], nomes: dict[str, str]) -> ControleFechamentoItemOut:
    updated_by = row.get("updated_by")
    uid = str(updated_by) if updated_by else None
    return ControleFechamentoItemOut(
        id=row.get("id"),
        competencia=row["competencia"],
        etapa=row["etapa"],
        empresa_slug=row["empresa_slug"],
        empresa=row["empresa"],
        liberado=bool(row.get("liberado")),
        obs=str(row.get("obs") or ""),
        updated_by=updated_by,
        updated_by_nome=nomes.get(uid) if uid else None,
        updated_at=row.get("updated_at"),
    )


def _resolve_nomes(client: Client, user_ids: set[str]) -> dict[str, str]:
    if not user_ids:
        return {}
    nomes: dict[str, str] = {}
    rows = (
        client.table("responsaveis")
        .select("auth_user_id,nome")
        .in_("auth_user_id", list(user_ids))
        .execute()
        .data
        or []
    )
    for row in rows:
        uid = row.get("auth_user_id")
        nome = (row.get("nome") or "").strip()
        if uid and nome:
            nomes[str(uid)] = nome
    return nomes


def _upsert_rows(
    client: Client,
    items: list[ControleFechamentoItemUpsert],
    user_id: str,
) -> list[dict[str, Any]]:
    payload = [
        {
            "competencia": item.competencia.isoformat(),
            "etapa": item.etapa,
            "empresa_slug": item.empresa_slug.strip(),
            "empresa": item.empresa.strip(),
            "liberado": item.liberado,
            "obs": (item.obs or "")[:500],
            "updated_by": user_id,
        }
        for item in items
    ]
    result = (
        client.table(TABLE)
        .upsert(payload, on_conflict="competencia,etapa,empresa_slug")
        .execute()
    )
    data = getattr(result, "data", None) or []
    if data:
        return data
    # Fallback se o PostgREST não devolver a representação do upsert.
    comps = {item.competencia.isoformat() for item in items}
    slugs = [item.empresa_slug.strip() for item in items]
    etapas = list({item.etapa for item in items})
    refreshed: list[dict[str, Any]] = []
    for comp in comps:
        rows = (
            client.table(TABLE)
            .select("*")
            .eq("competencia", comp)
            .in_("empresa_slug", slugs)
            .in_("etapa", etapas)
            .execute()
            .data
            or []
        )
        wanted = {
            (item.competencia.isoformat(), item.etapa, item.empresa_slug.strip())
            for item in items
        }
        for row in rows:
            key = (str(row["competencia"])[:10], row["etapa"], row["empresa_slug"])
            if key in wanted:
                refreshed.append(row)
    return refreshed


@router.get("", response_model=list[ControleFechamentoItemOut])
def list_status(
    user: Annotated[AuthUser, Depends(require_controle_fechamento)],
    client: Annotated[Client, Depends(get_db_client)],
    competencia: Annotated[str, Query(description="YYYY-MM ou YYYY-MM-01")],
) -> list[ControleFechamentoItemOut]:
    _ = user
    comp = _parse_competencia(competencia)
    rows = fetch_all(
        lambda: client.table(TABLE)
        .select("*")
        .eq("competencia", comp.isoformat())
        .order("empresa")
        .order("etapa")
        .order("id")
    )
    user_ids = {str(r["updated_by"]) for r in rows if r.get("updated_by")}
    nomes = _resolve_nomes(client, user_ids)
    return [_row_out(r, nomes) for r in rows]


@router.put("/item", response_model=ControleFechamentoItemOut)
def upsert_item(
    body: ControleFechamentoItemUpsert,
    user: Annotated[AuthUser, Depends(require_controle_fechamento_writer)],
    client: Annotated[Client, Depends(get_db_client)],
) -> ControleFechamentoItemOut:
    if body.etapa not in ETAPAS:
        raise HTTPException(status_code=422, detail="Etapa inválida")
    _assert_etapa_empresa(body.etapa, body.empresa)
    item = body.model_copy(
        update={"competencia": body.competencia.replace(day=1)},
    )
    rows = _upsert_rows(client, [item], user.id)
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Falha ao gravar status",
        )
    nomes = _resolve_nomes(client, {user.id})
    if user.id not in nomes and user.email:
        nomes[user.id] = user.email.split("@")[0]
    return _row_out(rows[0], nomes)


@router.post("/liberar-lote", response_model=list[ControleFechamentoItemOut])
def liberar_lote(
    body: LiberarLoteBody,
    user: Annotated[AuthUser, Depends(require_controle_fechamento_writer)],
    client: Annotated[Client, Depends(get_db_client)],
) -> list[ControleFechamentoItemOut]:
    comp = body.competencia.replace(day=1)
    for item in body.items:
        _assert_etapa_empresa(item.etapa, item.empresa)
    items = [
        item.model_copy(update={"competencia": comp, "liberado": True})
        for item in body.items
    ]
    rows = _upsert_rows(client, items, user.id)
    nomes = _resolve_nomes(client, {user.id})
    if user.id not in nomes and user.email:
        nomes[user.id] = user.email.split("@")[0]
    return [_row_out(r, nomes) for r in rows]


@router.post("/desfazer", response_model=list[ControleFechamentoItemOut])
def desfazer(
    body: DesfazerBody,
    user: Annotated[AuthUser, Depends(require_controle_fechamento_writer)],
    client: Annotated[Client, Depends(get_db_client)],
) -> list[ControleFechamentoItemOut]:
    for item in body.items:
        _assert_etapa_empresa(item.etapa, item.empresa)
    items = [
        item.model_copy(update={"competencia": item.competencia.replace(day=1)})
        for item in body.items
    ]
    rows = _upsert_rows(client, items, user.id)
    nomes = _resolve_nomes(client, {user.id})
    if user.id not in nomes and user.email:
        nomes[user.id] = user.email.split("@")[0]
    return [_row_out(r, nomes) for r in rows]
