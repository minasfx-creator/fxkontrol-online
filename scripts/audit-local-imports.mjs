import ts from 'typescript';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const format = (diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');

export function auditLocalImports(configPath = 'tsconfig.app.json') {
  const configFile = path.resolve(configPath);
  const root = path.dirname(configFile);
  const raw = ts.readConfigFile(configFile, ts.sys.readFile);
  if (raw.error) throw new Error(format(raw.error));
  const parsed = ts.parseJsonConfigFileContent(raw.config, ts.sys, root, undefined, configFile);
  if (parsed.errors.length) throw new Error(parsed.errors.map(format).join('\n'));
  const cache = ts.createModuleResolutionCache(root, ts.sys.useCaseSensitiveFileNames ? s => s : s => s.toLowerCase(), parsed.options);
  const missing = [];
  const files = parsed.fileNames.filter(file => /\.[cm]?[jt]sx?$/.test(file));
  for (const file of files) {
    const content = ts.sys.readFile(file);
    if (content === undefined) throw new Error('Cannot read ' + file);
    const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true);
    const check = (literal) => {
      if (!literal || !ts.isStringLiteralLike(literal)) return;
      const specifier = literal.text;
      const relative = /^\.\.?\//.test(specifier);
      const alias = specifier.startsWith('@/');
      if (!relative && !alias) return;
      const clean = specifier.replace(/[?#].*$/, '');
      const resolved = ts.resolveModuleName(clean, file, parsed.options, ts.sys, cache).resolvedModule;
      // Vite static assets and resource-query imports may be physical files
      // rather than TypeScript modules.
      const physical = relative ? path.resolve(path.dirname(file), clean) : path.resolve(root, 'src', clean.slice(2));
      if (resolved || ts.sys.fileExists(physical)) return;
      const { line, character } = source.getLineAndCharacterOfPosition(literal.getStart(source));
      missing.push({ file: path.relative(root, file).split(path.sep).join('/'), line: line + 1, column: character + 1, specifier });
    };
    const visit = (node) => {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) check(node.moduleSpecifier);
      else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) check(node.argument.literal);
      else if (ts.isExternalModuleReference(node)) check(node.expression);
      else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) check(node.arguments[0]);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  missing.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column);
  return { scanned: files.length, missing };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const strict = args.includes('--strict');
    const config = args.find(arg => !arg.startsWith('--')) || 'tsconfig.app.json';
    const result = auditLocalImports(config);
    console.log('Local import audit: ' + result.scanned + ' files, ' + result.missing.length + ' unresolved references.');
    for (const item of result.missing) console.log(item.file + ':' + item.line + ':' + item.column + ' -> ' + item.specifier);
    if (strict && result.missing.length) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
