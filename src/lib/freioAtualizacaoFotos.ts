// Cliente: a checagem de atualização do app empacotado contra as Releases do GitHub; foto e embedding nunca entram em requisicao.
// Limitação adaptativa no cliente (ESP-10, baseline A183, Google SRE
// Book, Handling Overload): conta pedidos tentados e aceitos numa
// janela declarada e recusa localmente, sem chegar a rede, a fração
// que passa do fator sobre os aceitos. Recusa local não e erro do
// serviço: e o cliente protegendo a cota e o serviço sobrecarregado.
interface ContadoresFreioAtualizacaoFotos {
  inicioJanelaMs: number;
  tentados: number;
  aceitos: number;
}

const JANELA_FREIOATUALIZACAOFOTOS_MS = 43200000;
const FATOR_FREIOATUALIZACAOFOTOS = 2;

export class FreioAtualizacaoFotos {
  private início: number;
  private tentados = 0;
  private aceitos = 0;

  constructor(inicioMs: number, salvo?: ContadoresFreioAtualizacaoFotos | null) {
    this.início = inicioMs;
    if (salvo && inicioMs - salvo.inicioJanelaMs < JANELA_FREIOATUALIZACAOFOTOS_MS) {
      this.início = salvo.inicioJanelaMs;
      this.tentados = Math.max(0, Math.floor(salvo.tentados) || 0);
      this.aceitos = Math.max(0, Math.floor(salvo.aceitos) || 0);
    }
  }

  private rolarJanela(agoraMs: number): void {
    if (agoraMs - this.início >= JANELA_FREIOATUALIZACAOFOTOS_MS) {
      this.início = agoraMs;
      this.tentados = 0;
      this.aceitos = 0;
    }
  }

  // Probabilidade de recusar o proximo pedido antes da rede.
  probabilidadeRecusa(agoraMs: number): number {
    this.rolarJanela(agoraMs);
    const excedente = this.tentados - FATOR_FREIOATUALIZACAOFOTOS * this.aceitos;
    if (excedente <= 0) return 0;
    return Math.min(1, excedente / (this.tentados + 1));
  }

  // true: pode chamar o serviço. false: recusado aqui, sem rede.
  podeChamar(agoraMs: number, sorteio: number = Math.random()): boolean {
    const p = this.probabilidadeRecusa(agoraMs);
    if (p > 0 && sorteio < p) return false;
    this.tentados += 1;
    return true;
  }

  registrarAceito(agoraMs: number): void {
    this.rolarJanela(agoraMs);
    this.aceitos += 1;
  }

  contadores(): ContadoresFreioAtualizacaoFotos {
    return { inicioJanelaMs: this.início, tentados: this.tentados, aceitos: this.aceitos };
  }
}
