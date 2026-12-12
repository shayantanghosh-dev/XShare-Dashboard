import { Document, Page, Text, View, StyleSheet, Link } from '@react-pdf/renderer'

/* ATS-friendly resume: single column, standard Helvetica, real selectable text,
   no tables/images/columns. Built with @react-pdf/renderer so the exported PDF
   is machine-readable (not a rasterized screenshot). */

const styles = StyleSheet.create({
  page: { paddingVertical: 34, paddingHorizontal: 42, fontSize: 10.5, fontFamily: 'Helvetica', color: '#111827', lineHeight: 1.4 },
  name: { fontSize: 21, fontFamily: 'Helvetica-Bold', color: '#0f172a' },
  contact: { fontSize: 9.5, color: '#374151', marginTop: 3 },
  link: { color: '#1d4ed8', textDecoration: 'none' },
  section: { marginTop: 12 },
  h2: { fontSize: 10.5, fontFamily: 'Helvetica-Bold', color: '#0f172a', letterSpacing: 1.2, borderBottomWidth: 1, borderBottomColor: '#cbd5e1', borderBottomStyle: 'solid', paddingBottom: 2, marginBottom: 5 },
  item: { marginBottom: 7 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  role: { fontSize: 10.5, fontFamily: 'Helvetica-Bold', color: '#111827', flex: 1, paddingRight: 8 },
  org: { fontSize: 9.5, color: '#374151', marginTop: 1 },
  dates: { fontSize: 9, color: '#6b7280' },
  bulletRow: { flexDirection: 'row', marginTop: 1.5, paddingLeft: 4 },
  bulletDot: { width: 10, fontSize: 10 },
  bulletText: { flex: 1 },
  body: { fontSize: 10, color: '#1f2937' },
})

const has = v => v && String(v).trim()
const clean = arr => (arr || []).map(s => (s || '').trim()).filter(Boolean)
const url = u => (u.startsWith('http') ? u : `https://${u}`)
const label = u => u.replace(/^https?:\/\//, '')

function Bullets({ items }) {
  const list = clean(items)
  if (!list.length) return null
  return list.map((b, i) => (
    <View key={i} style={styles.bulletRow}>
      <Text style={styles.bulletDot}>•</Text>
      <Text style={styles.bulletText}>{b}</Text>
    </View>
  ))
}

function Heading({ children }) {
  return <Text style={styles.h2}>{String(children).toUpperCase()}</Text>
}

export function ResumePDF({ data }) {
  const d = data || {}
  const c = d.contact || {}
  const links = c.links || {}
  const contactBits = [c.email, c.phone, c.location].filter(has)
  const linkBits = [links.portfolio, links.github, links.linkedin].filter(has)
  const skills = Array.isArray(d.skills) ? clean(d.skills) : []
  const achievements = clean(d.achievements)

  return (
    <Document author={c.name || 'xShare'} title={`${c.name || 'Resume'} — Resume`}>
      <Page size="A4" style={styles.page}>
        <Text style={styles.name}>{c.name || 'Your Name'}</Text>
        {contactBits.length > 0 && <Text style={styles.contact}>{contactBits.join('   |   ')}</Text>}
        {linkBits.length > 0 && (
          <Text style={styles.contact}>
            {linkBits.map((l, i) => (
              <Text key={i}>{i ? '   |   ' : ''}<Link style={styles.link} src={url(l)}>{label(l)}</Link></Text>
            ))}
          </Text>
        )}

        {has(d.summary) && (
          <View style={styles.section}>
            <Heading>Summary</Heading>
            <Text style={styles.body}>{d.summary.trim()}</Text>
          </View>
        )}

        {(d.experience || []).length > 0 && (
          <View style={styles.section}>
            <Heading>Experience</Heading>
            {d.experience.map((e, i) => (
              <View key={i} style={styles.item} wrap={false}>
                <View style={styles.rowBetween}>
                  <Text style={styles.role}>{[e.role, e.company].filter(has).join(' · ')}</Text>
                  <Text style={styles.dates}>{[e.start, e.end].filter(has).join(' – ')}</Text>
                </View>
                {has(e.location) && <Text style={styles.org}>{e.location}</Text>}
                <Bullets items={e.bullets} />
              </View>
            ))}
          </View>
        )}

        {(d.projects || []).length > 0 && (
          <View style={styles.section}>
            <Heading>Projects</Heading>
            {d.projects.map((p, i) => (
              <View key={i} style={styles.item} wrap={false}>
                <View style={styles.rowBetween}>
                  <Text style={styles.role}>{p.name || 'Project'}</Text>
                  {has(p.link) && <Link style={[styles.dates, styles.link]} src={url(p.link)}>{label(p.link)}</Link>}
                </View>
                {clean(p.tech).length > 0 && <Text style={styles.org}>{clean(p.tech).join(', ')}</Text>}
                <Bullets items={p.bullets} />
              </View>
            ))}
          </View>
        )}

        {(d.education || []).length > 0 && (
          <View style={styles.section}>
            <Heading>Education</Heading>
            {d.education.map((e, i) => (
              <View key={i} style={styles.item} wrap={false}>
                <View style={styles.rowBetween}>
                  <Text style={styles.role}>{[[e.degree, e.field].filter(has).join(', '), e.school].filter(has).join(' — ')}</Text>
                  <Text style={styles.dates}>{[e.start, e.end].filter(has).join(' – ')}</Text>
                </View>
                {has(e.grade) && <Text style={styles.org}>{e.grade}</Text>}
              </View>
            ))}
          </View>
        )}

        {skills.length > 0 && (
          <View style={styles.section}>
            <Heading>Skills</Heading>
            <Text style={styles.body}>{skills.join('  ·  ')}</Text>
          </View>
        )}

        {(d.certifications || []).length > 0 && (
          <View style={styles.section}>
            <Heading>Certifications</Heading>
            {d.certifications.map((cert, i) => (
              <Text key={i} style={[styles.body, { marginBottom: 2 }]}>{[cert.name, cert.issuer, cert.date].filter(has).join(' — ')}</Text>
            ))}
          </View>
        )}

        {achievements.length > 0 && (
          <View style={styles.section}>
            <Heading>Achievements</Heading>
            <Bullets items={achievements} />
          </View>
        )}
      </Page>
    </Document>
  )
}
