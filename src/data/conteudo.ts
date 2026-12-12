// Todo o texto do portfólio fica aqui. Para mudar o site, edite este arquivo.

export type Projeto = {
  id: 'argos' | 'pharos' | 'myacademy'
  nome: string
  frase?: string
  link: string
  descricao: string
  funcionalidades: string[]
  tecnologias: string[]
  simulador: { url: string; resumo: string }
}

export type Conhecimento = { nome: string; tipo: 'Linguagem' | 'Ferramenta' | 'Tecnologia'; estudo: boolean; pct: number; nota?: string }

const BASE = import.meta.env.BASE_URL

export const perfil = {
  nome: 'Gabriel Caldeira',
  papel: ['Estudante de Ciência da Computação', 'Desenvolvedor em formação'],
  frase: 'Transformando problemas reais em soluções tecnológicas.',
  intro:
    'Sou estudante de Ciência da Computação, interessado em engenharia de software e no desenvolvimento de soluções que simplificam processos, organizam informações e resolvem problemas concretos.',
  local: 'Caratinga, Minas Gerais, Brasil.',
  status: 'Em busca de oportunidades na área de tecnologia.',
  github: 'https://github.com/IamCaldeira',
  email: 'iamcaldeira.dev@gmail.com',
  linkedin: 'https://www.linkedin.com/in/iamcaldeira/',
}

export const sobre = {
  titulo: ['Mais do que escrever código,', 'entender problemas'],
  paragrafos: [
    'Meu interesse pela tecnologia está diretamente relacionado à possibilidade de transformar necessidades reais em soluções práticas. Atualmente curso Ciência da Computação na Rede de Ensino Doctum, com previsão de conclusão em dezembro de 2028.',
    'Tenho interesse em compreender como os sistemas são construídos, como os dados circulam e como diferentes tecnologias podem trabalhar juntas para resolver problemas.',
    'Busco desenvolver uma base sólida em programação, engenharia de software, infraestrutura e arquitetura de sistemas. Valorizo a organização, o planejamento e a aplicação prática do conhecimento.',
  ],
  ficha: [
    ['Curso', 'Ciência da Computação'],
    ['Instituição', 'Rede de Ensino Doctum'],
    ['Previsão de conclusão', 'Dezembro de 2028'],
    ['Localização', 'Caratinga — MG'],
  ],
}

export const interesses: [string, string][] = [
  ['Engenharia de Software', 'Como projetar, organizar e manter sistemas que continuam funcionando à medida que crescem.'],
  ['Desenvolvimento Full Stack', 'Construir aplicações completas, da interface ao servidor e ao banco de dados.'],
  ['Cibersegurança', 'Entender como sistemas são protegidos e por que falham, para construí-los com mais cuidado.'],
  ['Cloud Computing', 'Como aplicações são implantadas, escaladas e mantidas em infraestrutura na nuvem.'],
  ['Ciência de Dados', 'Transformar dados em informação útil para entender problemas e apoiar decisões.'],
  ['Redes de Computadores', 'Como os dados circulam entre máquinas, e o que faz uma rede ser confiável.'],
]

// Autoavaliação (0–100) de quanto já domino cada um. Ajuste os números aqui.
export const conhecimentos: Conhecimento[] = [
  { nome: 'C', tipo: 'Linguagem', estudo: false, pct: 70 },
  { nome: 'Python', tipo: 'Linguagem', estudo: false, pct: 75 },
  { nome: 'GitHub', tipo: 'Ferramenta', estudo: false, pct: 70 },
  { nome: 'Visual Studio Code', tipo: 'Ferramenta', estudo: false, pct: 80 },
  { nome: 'Figma', tipo: 'Ferramenta', estudo: false, pct: 50 },
  { nome: 'JavaScript', tipo: 'Linguagem', estudo: true, pct: 45, nota: 'aprendendo' },
  { nome: 'Node.js', tipo: 'Tecnologia', estudo: true, pct: 25 },
  { nome: 'React', tipo: 'Tecnologia', estudo: true, pct: 20 },
  { nome: 'Angular', tipo: 'Tecnologia', estudo: true, pct: 15 },
  { nome: 'Docker', tipo: 'Tecnologia', estudo: true, pct: 20 },
  { nome: 'Bancos de dados', tipo: 'Tecnologia', estudo: true, pct: 35 },
]

export const siglas: Record<string, [string, string]> = {
  C: ['C', 'purple'], Python: ['Py', 'blue'], JavaScript: ['JS', 'yellow'], GitHub: ['git', 'orange'],
  'Visual Studio Code': ['VS', 'blue'], Figma: ['Fg', 'purple'], 'Node.js': ['N', 'green'], React: ['Re', 'blue'],
  Angular: ['Ng', 'orange'], Docker: ['Dk', 'blue'], 'Bancos de dados': ['DB', 'green'],
}

export const argos = {
  problema: [
    'O controle patrimonial é um processo que exige organização, rastreabilidade e conferência constante. Em muitas administrações públicas, a realização de inventários pode representar um grande desafio operacional, especialmente quando há limitações de equipe, equipamentos e infraestrutura.',
    'O Argos surge como uma proposta de modernização desse processo, aproximando a gestão patrimonial de ferramentas digitais acessíveis.',
  ],
  fluxo: [
    ['Vistoria em campo', 'Operação offline durante a vistoria.'],
    ['Leitura da plaqueta', 'A câmera do celular lê a plaqueta patrimonial.'],
    ['Registro do bem', 'Informações e registro fotográfico do bem.'],
    ['Sincronização', 'Os dados coletados são sincronizados com o servidor.'],
    ['Gestão patrimonial', 'Inventários, unidades, transferências e divergências.'],
    ['Relatórios', 'PDF e Excel, e comparação entre inventários.'],
  ],
}

export const projetos: Projeto[] = [
  {
    id: 'argos', nome: 'Argos', frase: 'Cem olhos, sem perdas.', link: 'https://github.com/IamCaldeira/Argos',
    descricao:
      'Um sistema de vistoria patrimonial desenvolvido para modernizar o processo de inventário e acompanhamento de bens móveis. A solução integra uma interface web e um aplicativo Android, permitindo utilizar a câmera do celular para realizar leituras de plaquetas patrimoniais e registrar informações diretamente durante as vistorias.',
    funcionalidades: ['Leitura de plaquetas patrimoniais pela câmera.', 'Operação offline.', 'Sincronização com servidor.', 'Controle de inventários e unidades.', 'Registro fotográfico dos bens.', 'Identificação de transferências e divergências.', 'Geração de relatórios em PDF e Excel.', 'Comparação entre inventários.', 'Controle de usuários.', 'Autenticação em duas etapas.', 'Infraestrutura com Docker, HTTPS e backup cifrado.'],
    tecnologias: ['Python', 'JavaScript', 'HTML', 'CSS', 'SQLite', 'Node.js', 'Docker', 'Android'],
    simulador: { url: `${BASE}simulador-argos/index.html`, resumo: 'app Android + site' },
  },
  {
    id: 'pharos', nome: 'Pharos', link: 'https://github.com/IamCaldeira/Pharos',
    descricao:
      'Uma solução para levantamento e vistoria visual de frotas municipais, com foco na padronização dos registros, organização das informações e acompanhamento das condições dos veículos.',
    funcionalidades: ['Roteiro padronizado de fotografias.', 'Registro de localização GPS, data e hora.', 'Funcionamento offline.', 'Comunicação entre celular e notebook.', 'Painel de acompanhamento.', 'Controle de divergências.', 'Relatórios individuais e consolidados.', 'Códigos de autenticidade nos relatórios.'],
    tecnologias: ['Python', 'SQLite', 'HTML', 'CSS', 'JavaScript', 'Flutter', 'Dart', 'OpenStreetMap'],
    simulador: { url: `${BASE}simulador-pharos/index.html`, resumo: 'servidor + painel + app' },
  },
  {
    id: 'myacademy', nome: 'MyAcademy', link: 'https://github.com/IamCaldeira/MyAcademy',
    descricao:
      'Uma plataforma local para organização e acompanhamento de cursos em vídeo, com recursos voltados à produtividade e ao gerenciamento do aprendizado.',
    funcionalidades: ['Biblioteca automática de cursos.', 'Registro automático de progresso.', 'Player com legendas e controle de velocidade.', 'Anotações vinculadas ao momento do vídeo.', 'Metas diárias.', 'Calendário e histórico de aprendizagem.', 'Pesquisa de conteúdo.', 'Backup local.', 'Funcionamento offline.'],
    tecnologias: ['Python', 'SQLite', 'HTML', 'CSS', 'JavaScript'],
    simulador: { url: `${BASE}simulador-myacademy/index.html`, resumo: 'programa local' },
  },
]

export const metodo: [string, string][] = [
  ['Identificar problemas reais', 'Partir de uma necessidade concreta, observada no dia a dia.'],
  ['Analisar necessidades', 'Entender quem usa, o que precisa e quais são as limitações.'],
  ['Planejar soluções', 'Definir escopo, etapas e estrutura antes de construir.'],
  ['Organizar informações', 'Estruturar dados e fluxos para que o sistema faça sentido.'],
  ['Desenvolver incrementalmente', 'Construir em partes pequenas, conferindo cada passo.'],
  ['Buscar soluções funcionais', 'Priorizar o que de fato resolve o problema.'],
  ['Entender o sistema completo', 'Conhecer como cada parte se conecta, da interface à infraestrutura.'],
]

export const integrador =
  'Ao longo da graduação, participo de atividades de Projeto Integrador, nas quais grupos de estudantes discutem necessidades reais e desenvolvem propostas de soluções para problemas identificados na comunidade. Essa experiência fortalece minha visão sobre a aplicação prática da tecnologia e a importância de compreender o problema antes de construir a solução.'

export const trajetoria = {
  titulo: 'Construindo uma trajetória em tecnologia',
  etapas: [
    ['Construir uma base sólida', 'Aprofundar conhecimentos em programação, engenharia de software, desenvolvimento web e construção de aplicações.', 'andamento'],
    ['Evoluir como desenvolvedor Full Stack', 'Ampliar conhecimentos em frontend, backend, bancos de dados, APIs, infraestrutura e arquitetura de aplicações.', 'planejado'],
    ['Especialização futura', 'Desenvolver conhecimentos mais aprofundados em Redes, Cloud Computing e Cibersegurança.', 'planejado'],
  ] as [string, string, 'andamento' | 'planejado'][],
  tipos: ['Certificado', 'Projeto', 'Evento', 'Acadêmico', 'Contribuição', 'Marco'],
}

export const oportunidades = {
  texto: [
    'Estou construindo minha trajetória na tecnologia com dedicação, curiosidade e objetivos bem definidos. Quero fazer parte de projetos reais, aprender com profissionais experientes e contribuir com soluções que façam diferença.',
    'Não procuro apenas uma oportunidade para começar, mas um ambiente onde possa evoluir e construir uma carreira sólida.',
  ],
  itens: ['Estágio em Tecnologia da Informação', 'Jovem Aprendiz', 'Desenvolvedor Júnior', 'Projetos Freelance', 'Oportunidades remotas'],
}

export const contato = {
  texto: 'Estou aberto a oportunidades, projetos e conexões com pessoas que compartilham o interesse por tecnologia e inovação.',
}
