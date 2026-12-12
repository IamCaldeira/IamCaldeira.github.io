import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Cursor, FieldCanvas, Progress } from './components/Efeitos'
import { Icon, Mark } from './components/Icon'
import { AcademyVisual, PharosVisual } from './components/Visuais'
import './visuais.css'
import {
  argos, conhecimentos, contato, integrador, interesses, metodo, oportunidades, perfil, projetos, sobre, trajetoria,
  type Projeto,
} from './data/conteudo'

const NAV = [
  ['inicio', 'Origem'], ['sobre', 'Perfil'], ['conhecimentos', 'Sinais'],
  ['projetos', 'Órbitas'], ['trajetoria', 'Trajetória'], ['contato', 'Contato'],
] as const

// Faixa laranja: o texto é repetido para que cada metade seja sempre mais larga que a tela.
const FAIXA = Array.from({ length: 4 }, () => ['REDES', 'CIBERSEGURANÇA', 'CIÊNCIA DE DADOS', 'ENGENHARIA DE SOFTWARE', 'FULL STACK', 'CLOUD']).flat()

const dois = (n: number) => String(n).padStart(2, '0')
const semPonto = (s: string) => s.replace(/\.$/, '')
const [ARGOS, PHAROS, MYACADEMY] = projetos

function Code({ n, children }: { n: string; children: ReactNode }) {
  return <div className="section-code"><span>{n}</span><i />{children}</div>
}

const NovaAba = () => <span className="sr">(abre em nova aba)</span>

function SimBtn({ p, className = 'btn btn--signal' }: { p: Projeto; className?: string }) {
  return <a className={className} href={p.simulador.url}>Abrir o simulador <Icon name="play" size={16} /></a>
}

function RepoBtn({ p, className = 'btn' }: { p: Projeto; className?: string }) {
  return (
    <a className={className} href={p.link} target="_blank" rel="noopener noreferrer">
      Repositório <Icon name="external" size={16} /><NovaAba />
    </a>
  )
}

function ProjectCard({ p, mod, n, tag, visual }: { p: Projeto; mod: string; n: string; tag: string; visual: ReactNode }) {
  return (
    <article className={`project-card project-card--${mod} magnet`} data-reveal>
      <div className="project-card__visual">{visual}<small>{tag}</small></div>
      <div className="project-card__copy">
        <span>{n} / 03 · {p.simulador.resumo}</span>
        <h3>{p.nome.toUpperCase()}</h3>
        <p>{p.descricao}</p>
        <ul>{p.funcionalidades.map((f) => <li key={f}>{semPonto(f)}</li>)}</ul>
        <div className="project-card__foot"><small>{p.tecnologias.join(' · ')}</small></div>
        <div className="project-card__actions">
          <SimBtn p={p} className="btn btn--ink" />
          <RepoBtn p={p} className="btn btn--line" />
        </div>
      </div>
    </article>
  )
}

export default function App() {
  const mainRef = useRef<HTMLElement>(null)
  const [ativa, setAtiva] = useState('inicio')
  const [menuAberto, setMenuAberto] = useState(false)

  useEffect(() => {
    const root = mainRef.current
    if (!root) return
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => {
        if (!e.isIntersecting) return
        e.target.classList.add('is-visible')
        if (e.target.id) setAtiva(e.target.id)
      }),
      { rootMargin: '-20% 0px -25%', threshold: 0.08 },
    )
    root.querySelectorAll('[data-reveal], section[id]').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  const linguagens = conhecimentos.filter((c) => c.tipo === 'Linguagem')
  const ferramentas = conhecimentos.filter((c) => c.tipo === 'Ferramenta')
  const estudo = conhecimentos.filter((c) => c.tipo === 'Tecnologia')
  const [p1, ...pResto] = sobre.paragrafos[0].split('. ')
  const [i1, ...iResto] = integrador.split('. ')

  return (
    <div className="site">
      <FieldCanvas />
      <Cursor />
      <Progress />

      <header className="header">
        <a href="#inicio" className="identity" aria-label="Ir para o início"><Mark /><span><b>Gabriel</b> Caldeira</span></a>
        <nav className={`nav${menuAberto ? ' nav--open' : ''}`} id="nav" aria-label="Navegação principal">
          {NAV.map(([id, rotulo], i) => (
            <a key={id} href={`#${id}`} className={ativa === id ? 'active' : undefined} onClick={() => setMenuAberto(false)}>
              <i>{dois(i + 1)}</i>{rotulo}
            </a>
          ))}
        </nav>
        <div className="header__status"><i /> disponível para oportunidades</div>
        <button
          className={`menu${menuAberto ? ' menu--open' : ''}`} aria-label="Alternar menu" aria-expanded={menuAberto}
          aria-controls="nav" onClick={() => setMenuAberto((v) => !v)}
        >
          <span /><span />
        </button>
      </header>

      <main id="main" ref={mainRef}>
        <section className="hero" id="inicio">
          <div className="hero__coordinates"><span>19.79° S</span><span>42.14° W</span><span>CAMPO / GC-01</span></div>
          <div className="hero__copy">
            <p className="hero__kick"><span>Portfólio / 2026</span> {perfil.papel[0]}</p>
            <h1><span>Problemas reais.</span><strong>Soluções tecnológicas.</strong></h1>
            <p className="hero__lead">
              Sou <b>{perfil.nome}</b>, {perfil.intro.replace(/^Sou /, '')} {perfil.frase}
            </p>
            <div className="hero__actions">
              <a className="btn btn--signal" href="#projetos">Explorar projetos <Icon name="arrow" /></a>
              <a className="btn" href="#contato">Entrar em contato</a>
              <a className="btn" href={perfil.github} target="_blank" rel="noopener noreferrer">GitHub <Icon name="external" size={16} /><NovaAba /></a>
            </div>
          </div>
          <div className="reactor magnet" aria-label="Identidade visual GC em um campo orbital">
            <div className="reactor__halo reactor__halo--a"><span /><span /><span /></div>
            <div className="reactor__halo reactor__halo--b"><span /><span /></div>
            <div className="reactor__halo reactor__halo--c" />
            <div className="reactor__core"><Mark /><small>NÚCLEO<br />GC</small></div>
            <div className="reactor__label reactor__label--one"><i /> análise</div>
            <div className="reactor__label reactor__label--two"><i /> construção</div>
            <div className="reactor__label reactor__label--three"><i /> evolução</div>
          </div>
          <div className="hero__footer">
            <div><span>Localização</span>Caratinga · Minas Gerais · Brasil</div>
            <div><span>Status</span>{perfil.status}</div>
            <a href="#sobre">iniciar trajetória <b>↓</b></a>
          </div>
        </section>

        <div className="telemetry" aria-hidden="true">
          <div>
            {[0, 1].map((metade) => (
              <span key={metade} className="telemetry__run">
                {FAIXA.map((t, i) => <span key={i}>{t}<i /></span>)}
              </span>
            ))}
          </div>
        </div>

        <section className="about" id="sobre">
          <div className="shell">
            <Code n="02">Perfil vetorial</Code>
            <div className="about__head" data-reveal>
              <h2>{sobre.titulo[0]}<br /><em>{sobre.titulo[1]}.</em></h2>
              <p>{perfil.frase}</p>
            </div>
            <div className="about__matrix">
              <div className="portrait-zone magnet" data-reveal>
                <div className="portrait-zone__scan" />
                <svg viewBox="0 0 380 470" role="img" aria-label="Área reservada para um futuro retrato">
                  <circle cx="190" cy="166" r="76" />
                  <path d="M54 452c12-112 67-171 136-171s124 59 136 171" />
                  <path d="M164 173c4 28 14 43 26 43s22-15 26-43" />
                </svg>
                <span>foto em breve</span><b>GC<br />00.1</b>
              </div>
              <div className="about__text" data-reveal>
                <p className="large">{p1}.</p>
                <p>{pResto.join('. ')} {sobre.paragrafos[1]}</p>
                <p>{sobre.paragrafos[2]}</p>
                <dl>
                  {sobre.ficha.map(([k, v]) => (
                    <div key={k}><dt>{k.replace('Previsão de conclusão', 'Conclusão')}</dt><dd>{v}</dd></div>
                  ))}
                </dl>
              </div>
            </div>
            <div className="interest-field" data-reveal>
              <div className="interest-field__center"><span>{dois(interesses.length)}</span>campos<br />de interesse</div>
              {interesses.map(([t, d], i) => (
                <article key={t} className={`interest interest--${i + 1} magnet`}><span>{dois(i + 1)}</span><h3>{t}</h3><p>{d}</p></article>
              ))}
              <svg className="interest-lines" viewBox="0 0 1200 620" preserveAspectRatio="none" aria-hidden="true">
                <path d="M600 310 150 100M600 310 600 70M600 310 1050 110M600 310 160 520M600 310 600 560M600 310 1050 510" />
              </svg>
            </div>
            <p className="field-note" data-reveal>Interesse, não especialização.</p>
          </div>
        </section>

        <section className="knowledge" id="conhecimentos">
          <div className="shell">
            <Code n="03">Sinais e frequências</Code>
            <div className="knowledge__head" data-reveal>
              <h2>Conhecimento é uma<br /><em>frequência em evolução.</em></h2>
              <div className="key"><span><i /> uso atual</span><span><i /> em estudo</span></div>
            </div>
            <div className="signal-board" data-reveal>
              <div className="signal-board__scope" aria-hidden="true">
                <svg viewBox="0 0 1000 180" preserveAspectRatio="none">
                  <path d="M0 90h80l16-40 28 95 32-76 24 21h85l18-56 35 112 30-77 26 21h90l20-44 26 87 40-66 24 23h90l18-60 29 121 38-85 26 44h110" />
                </svg>
                <span>LEITURA DE SINAL / BASE TÉCNICA</span>
              </div>
              {[
                ['01', 'Linguagens', 'Uso atual', linguagens, true],
                ['02', 'Ferramentas', 'Uso atual', ferramentas, true],
                ['03', 'Tecnologias', 'Em estudo', estudo, false],
              ].map(([n, titulo, sub, lista, atual]) => (
                <div key={n as string} className={`signal-row${atual ? ' signal-row--current' : ''}`}>
                  <div><span>{n as string}</span><h3>{titulo as string}</h3><small>{sub as string}</small></div>
                  <div className="tokens">
                    {(lista as typeof conhecimentos).map((c) =>
                      c.estudo ? <b key={c.nome} className="learning">{c.nome}{c.nota && <> <small>{c.nota}</small></>}</b> : <b key={c.nome}>{c.nome}</b>,
                    )}
                  </div>
                </div>
              ))}
            </div>
            <p className="field-note" data-reveal>Sem níveis nem porcentagens: o que já uso e o que estou estudando agora.</p>
          </div>
        </section>

        <section className="projects" id="projetos">
          <div className="shell">
            <Code n="04">Corpos em órbita</Code>
            <div className="projects__head" data-reveal>
              <h2>Projetos com<br /><em>gravidade própria.</em></h2>
              <p>Três sistemas públicos nascidos da observação de necessidades concretas. Cada um tem um simulador: o sistema de verdade rodando no navegador, com dados fictícios, que abre em outra página.</p>
            </div>
            <article className="argos" data-reveal>
              <div className="argos__top">
                <div className="argos__index"><span>PROJETO PRINCIPAL</span><b>01 / 03</b></div>
                <div className="argos__title"><small>{ARGOS.frase}</small><h3>ARGOS</h3></div>
                <div className="argos__links">
                  <a className="argos__sim" href={ARGOS.simulador.url}>Abrir o simulador <Icon name="play" size={16} /></a>
                  <a href={ARGOS.link} target="_blank" rel="noopener noreferrer">Abrir repositório <Icon name="external" /><NovaAba /></a>
                </div>
              </div>
              <div className="argos__body">
                <div className="argos__story">
                  <div><span>O problema</span><p>{argos.problema[0]}</p><p style={{ marginTop: 12 }}>{argos.problema[1]}</p></div>
                  <div><span>A solução proposta</span><p>{ARGOS.descricao}</p></div>
                </div>
                <div className="argos__orbit magnet" aria-label="Diagrama conceitual da integração do Argos">
                  <div className="orbit-system">
                    <div className="orbit-system__ring ring-a"><i /><i /><i /></div>
                    <div className="orbit-system__ring ring-b"><i /><i /></div>
                    <div className="orbit-system__center"><b>A</b><small>ARGOS<br />CORE</small></div>
                    <div className="satellite satellite--mobile"><Icon name="camera" /><span>Android</span><small>campo · offline</small></div>
                    <div className="satellite satellite--server"><Icon name="sync" /><span>Servidor</span><small>sincronização</small></div>
                    <div className="satellite satellite--web"><Icon name="report" /><span>Sistema web</span><small>gestão · relatórios</small></div>
                  </div>
                </div>
              </div>
              <div className="argos__flow">
                {argos.fluxo.map(([t, d], i) => (
                  <div key={t}><span>{dois(i + 1)}</span><i /><p>{t}</p><small>{d}</small></div>
                ))}
              </div>
              <div className="argos__bottom">
                <div>
                  <span className="micro">Módulos e funcionalidades</span>
                  <ul>{ARGOS.funcionalidades.map((f) => <li key={f}><Icon name="check" size={14} />{semPonto(f)}</li>)}</ul>
                </div>
                <div className="stack">
                  <span className="micro">Tecnologias associadas</span>
                  <div>{ARGOS.tecnologias.map((t) => <b key={t}>{t}</b>)}</div>
                  <div className="argos__cta">
                    <span className="micro">Teste o sistema</span>
                    <p>O app Android e o site de verdade, com dados fictícios: a câmera lê plaquetas e as leituras chegam ao computador.</p>
                    <SimBtn p={ARGOS} />
                  </div>
                </div>
              </div>
            </article>
            <div className="project-pair">
              <ProjectCard
                p={PHAROS} mod="pharos" n="02" tag="GPS / FROTA / CAMPO"
                visual={<PharosVisual />}
              />
              <ProjectCard
                p={MYACADEMY} mod="academy" n="03" tag="APRENDIZADO / PROGRESSO / OFFLINE"
                visual={<AcademyVisual />}
              />
            </div>
          </div>
        </section>

        <section className="trajectory" id="trajetoria">
          <div className="shell">
            <Code n="05">Método e trajetória</Code>
            <div className="trajectory__head" data-reveal><h2>Como penso e construo<br /><em>um projeto.</em></h2></div>
            <div className="method" data-reveal>
              {metodo.map(([t, d], i) => <article key={t}><span>{dois(i + 1)}</span><i /><h3>{t}</h3><p>{d}</p></article>)}
            </div>
            <div className="integrator" data-reveal>
              <div><span>Experiência prática</span><b>Projeto Integrador<br />Práticas de Extensão</b></div>
              <blockquote>“{i1}.”</blockquote>
              <p>{iResto.join('. ')}</p>
            </div>
            <div className="goals" data-reveal>
              <div className="goals__intro"><span>VETOR DE EVOLUÇÃO</span><h2>{trajetoria.titulo}.</h2></div>
              <div className="goals__list">
                {trajetoria.etapas.map(([t, d, s], i) => (
                  <article key={t}><span>{s === 'andamento' ? 'EM ANDAMENTO' : 'PLANEJADO'} / {dois(i + 1)}</span><h3>{t}</h3><p>{d}</p></article>
                ))}
              </div>
            </div>
            <div className="records" data-reveal>
              <span>REGISTROS / 00</span>
              <p>Nenhum registro ainda. Certificados, projetos, eventos e marcos reais entram aqui, com data.</p>
              <div>{trajetoria.tipos.map((t) => <b key={t}>{t}</b>)}</div>
            </div>
          </div>
        </section>

        <section className="opportunities">
          <div className="opportunities__field" aria-hidden="true"><i /><i /><i /><i /></div>
          <div className="shell opportunities__layout">
            <Code n="06">Oportunidades</Code>
            <div data-reveal>
              <h2>Pronto para transformar<br />conhecimento em <em>experiência.</em></h2>
              {oportunidades.texto.map((p) => <p key={p}>{p}</p>)}
              <a className="btn btn--signal" href="#contato">Entrar em contato <Icon name="arrow" /></a>
            </div>
            <div className="opportunities__list" data-reveal>
              {oportunidades.itens.map((t, i) => <div key={t}><span>{dois(i + 1)}</span><p>{t}</p><i /></div>)}
            </div>
          </div>
        </section>

        <section className="contact" id="contato">
          <div className="shell">
            <div className="contact__top"><Code n="07">Contato</Code><a href="#inicio">voltar à origem ↑</a></div>
            <div className="contact__main" data-reveal>
              <div>
                <p>{contato.texto}</p>
                <h2>Vamos<br />construir <em>algo?</em></h2>
                <a className="btn btn--signal contact__mail" href={`mailto:${perfil.email}`}>Enviar e-mail <Icon name="arrow" /></a>
              </div>
              <div className="contact__channels">
                <a href={`mailto:${perfil.email}`}><Icon name="mail" size={25} /><span><small>E-mail</small>{perfil.email}</span><Icon name="arrow" /></a>
                <a href={perfil.linkedin} target="_blank" rel="noopener noreferrer"><Icon name="linkedin" size={25} /><span><small>LinkedIn</small>linkedin.com/in/iamcaldeira</span><Icon name="external" /></a>
                <a href={perfil.github} target="_blank" rel="noopener noreferrer"><Icon name="github" size={25} /><span><small>GitHub</small>github.com/IamCaldeira</span><Icon name="external" /></a>
              </div>
            </div>
            <footer>
              <div className="footer__brand"><Mark /><span>{perfil.nome}<br /><small>{perfil.papel[0]}</small></span></div>
              <div><Icon name="pin" /> Caratinga — Minas Gerais, Brasil</div>
              <p>© 2026 · Campo GC</p>
            </footer>
          </div>
        </section>
      </main>
    </div>
  )
}
