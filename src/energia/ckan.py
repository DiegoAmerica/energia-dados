"""Cliente genérico para portais CKAN (ANEEL e CCEE usam o mesmo padrão).

- package_show  -> lista os resources (arquivos) de um dataset
- datastore_search -> baixa os registros de um resource, paginado

A CCEE bloqueia clientes HTTP "não-navegador"; por isso, quando o curl_cffi
está instalado, a sessão imita o Chrome (mesma técnica do lambda
etl_ccee_dados_abertos).
"""
from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor

import pandas as pd

from energia import config


def _sessao(imitar_navegador: bool):
    if imitar_navegador:
        try:
            from curl_cffi.requests import Session
            return Session(impersonate="chrome")
        except ImportError:
            pass
    import requests
    s = requests.Session()
    s.headers["User-Agent"] = "Mozilla/5.0 (energia-dados ETL)"
    return s


class CkanClient:
    def __init__(self, base_url: str, imitar_navegador: bool = False,
                 page_size: int = config.PAGE_SIZE, timeout: int = config.TIMEOUT,
                 workers: int = config.PAGE_WORKERS, tentativas: int = 5):
        self.base = base_url.rstrip("/")
        self.sessao = _sessao(imitar_navegador)
        self.page_size = page_size
        self.timeout = timeout
        self.workers = workers
        self.tentativas = tentativas

    # ------------------------------------------------------------ HTTP
    def _get(self, acao: str, params: dict) -> dict:
        ultimo_erro = None
        for tentativa in range(1, self.tentativas + 1):
            try:
                r = self.sessao.get(f"{self.base}/{acao}", params=params, timeout=self.timeout)
                if r.status_code >= 500 or r.status_code == 429:
                    raise ConnectionError(f"HTTP {r.status_code}")
                r.raise_for_status()
                dados = r.json()
                if not dados.get("success"):
                    raise ValueError(f"CKAN success=false: {dados.get('error')}")
                return dados["result"]
            except ValueError:
                raise
            except Exception as e:  # rede / 5xx: espera e tenta de novo
                ultimo_erro = e
                espera = 2 ** tentativa
                print(f"    tentativa {tentativa}/{self.tentativas} falhou ({e}); "
                      f"aguardando {espera}s")
                time.sleep(espera)
        raise ConnectionError(f"{acao} {params} falhou: {ultimo_erro}")

    # ------------------------------------------------------------ catálogo
    def resources(self, dataset: str) -> list[dict]:
        """Lista de resources do dataset: [{id, name, created, ...}, ...]."""
        return self._get("package_show", {"id": dataset}).get("resources", [])

    # ------------------------------------------------------------ dados
    def _pagina(self, resource_id: str, offset: int) -> dict:
        return self._get("datastore_search", {
            "resource_id": resource_id, "limit": self.page_size, "offset": offset})

    def baixar(self, resource_id: str, rotulo: str = "") -> pd.DataFrame:
        """Baixa todos os registros do resource (1ª página + demais em paralelo)."""
        rotulo = rotulo or resource_id
        primeira = self._pagina(resource_id, 0)
        total = int(primeira.get("total") or 0)
        paginas = {0: primeira["records"]}
        offsets = list(range(self.page_size, total, self.page_size))
        print(f"  {rotulo}: {total} registros em {len(offsets) + 1} páginas")

        if offsets:
            with ThreadPoolExecutor(max_workers=self.workers) as pool:
                for off, res in zip(offsets, pool.map(
                        lambda o: self._pagina(resource_id, o)["records"], offsets)):
                    paginas[off] = res

        # se a última página veio cheia, o total era estimado: segue até acabar
        off = max(paginas)
        while len(paginas[off]) == self.page_size:
            off += self.page_size
            paginas[off] = self._pagina(resource_id, off)["records"]

        registros = [r for off in sorted(paginas) for r in paginas[off]]
        if total and len(registros) != total:
            # o CKAN pode estimar o total em tabelas grandes; avisa e segue
            print(f"  (aviso) {rotulo}: total informado {total}, recebido {len(registros)}")
        return pd.DataFrame.from_records(registros)
