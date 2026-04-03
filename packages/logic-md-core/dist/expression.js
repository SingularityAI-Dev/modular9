// =============================================================================
// Expression Engine: Lexer + Pratt Parser
// =============================================================================
// Converts expression strings into a typed AST.
// Pipeline: tokenize(input) -> Token[] -> parse(tokens) -> ASTNode
// No eval() or Function constructor -- custom recursive descent Pratt parser.
// =============================================================================
const MAX_AST_DEPTH = 50;
// -----------------------------------------------------------------------------
// ExpressionError
// -----------------------------------------------------------------------------
export class ExpressionError extends Error {
    position;
    constructor(message, position) {
        super(message);
        this.name = "ExpressionError";
        this.position = position;
    }
}
// -----------------------------------------------------------------------------
// Token Types & Token
// -----------------------------------------------------------------------------
export var TokenType;
(function (TokenType) {
    TokenType["Number"] = "Number";
    TokenType["String"] = "String";
    TokenType["Boolean"] = "Boolean";
    TokenType["Null"] = "Null";
    TokenType["Identifier"] = "Identifier";
    TokenType["Dot"] = "Dot";
    TokenType["EqualEqual"] = "EqualEqual";
    TokenType["BangEqual"] = "BangEqual";
    TokenType["Less"] = "Less";
    TokenType["Greater"] = "Greater";
    TokenType["LessEqual"] = "LessEqual";
    TokenType["GreaterEqual"] = "GreaterEqual";
    TokenType["AmpAmp"] = "AmpAmp";
    TokenType["PipePipe"] = "PipePipe";
    TokenType["Bang"] = "Bang";
    TokenType["Question"] = "Question";
    TokenType["Colon"] = "Colon";
    TokenType["LeftParen"] = "LeftParen";
    TokenType["RightParen"] = "RightParen";
    TokenType["Comma"] = "Comma";
    TokenType["EOF"] = "EOF";
})(TokenType || (TokenType = {}));
// -----------------------------------------------------------------------------
// Precedence Levels
// -----------------------------------------------------------------------------
var Precedence;
(function (Precedence) {
    Precedence[Precedence["None"] = 0] = "None";
    Precedence[Precedence["Ternary"] = 1] = "Ternary";
    Precedence[Precedence["Or"] = 2] = "Or";
    Precedence[Precedence["And"] = 3] = "And";
    Precedence[Precedence["Equality"] = 4] = "Equality";
    Precedence[Precedence["Comparison"] = 5] = "Comparison";
    Precedence[Precedence["Unary"] = 6] = "Unary";
    Precedence[Precedence["Call"] = 7] = "Call";
    Precedence[Precedence["Member"] = 8] = "Member";
})(Precedence || (Precedence = {}));
function getInfixPrecedence(type) {
    switch (type) {
        case TokenType.Question:
            return Precedence.Ternary;
        case TokenType.PipePipe:
            return Precedence.Or;
        case TokenType.AmpAmp:
            return Precedence.And;
        case TokenType.EqualEqual:
        case TokenType.BangEqual:
            return Precedence.Equality;
        case TokenType.Less:
        case TokenType.Greater:
        case TokenType.LessEqual:
        case TokenType.GreaterEqual:
            return Precedence.Comparison;
        case TokenType.Dot:
            return Precedence.Member;
        default:
            return Precedence.None;
    }
}
// -----------------------------------------------------------------------------
// Lexer
// -----------------------------------------------------------------------------
function isDigit(ch) {
    return ch >= "0" && ch <= "9";
}
function isAlpha(ch) {
    return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_";
}
function isAlphaNumeric(ch) {
    return isAlpha(ch) || isDigit(ch);
}
export function tokenize(input) {
    const tokens = [];
    let pos = 0;
    while (pos < input.length) {
        const ch = input[pos];
        // Skip whitespace
        if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
            pos++;
            continue;
        }
        // Two-character operators (check before single-char)
        if (pos + 1 < input.length) {
            const two = `${input[pos]}${input[pos + 1]}`;
            let twoCharType;
            switch (two) {
                case "==":
                    twoCharType = TokenType.EqualEqual;
                    break;
                case "!=":
                    twoCharType = TokenType.BangEqual;
                    break;
                case "<=":
                    twoCharType = TokenType.LessEqual;
                    break;
                case ">=":
                    twoCharType = TokenType.GreaterEqual;
                    break;
                case "&&":
                    twoCharType = TokenType.AmpAmp;
                    break;
                case "||":
                    twoCharType = TokenType.PipePipe;
                    break;
            }
            if (twoCharType !== undefined) {
                tokens.push({ type: twoCharType, value: two, position: pos });
                pos += 2;
                continue;
            }
        }
        // Single-character operators and delimiters
        let singleType;
        switch (ch) {
            case ".":
                singleType = TokenType.Dot;
                break;
            case "<":
                singleType = TokenType.Less;
                break;
            case ">":
                singleType = TokenType.Greater;
                break;
            case "!":
                singleType = TokenType.Bang;
                break;
            case "?":
                singleType = TokenType.Question;
                break;
            case ":":
                singleType = TokenType.Colon;
                break;
            case "(":
                singleType = TokenType.LeftParen;
                break;
            case ")":
                singleType = TokenType.RightParen;
                break;
            case ",":
                singleType = TokenType.Comma;
                break;
        }
        if (singleType !== undefined) {
            tokens.push({ type: singleType, value: ch, position: pos });
            pos++;
            continue;
        }
        // Number literals
        if (isDigit(ch)) {
            const start = pos;
            while (pos < input.length && isDigit(input[pos])) {
                pos++;
            }
            if (pos < input.length && input[pos] === ".") {
                pos++;
                while (pos < input.length && isDigit(input[pos])) {
                    pos++;
                }
            }
            tokens.push({
                type: TokenType.Number,
                value: input.slice(start, pos),
                position: start,
            });
            continue;
        }
        // String literals
        if (ch === '"' || ch === "'") {
            const quote = ch;
            const start = pos;
            pos++; // skip opening quote
            const strStart = pos;
            while (pos < input.length && input[pos] !== quote) {
                pos++;
            }
            if (pos >= input.length) {
                throw new ExpressionError(`Unterminated string literal`, start);
            }
            const value = input.slice(strStart, pos);
            pos++; // skip closing quote
            tokens.push({ type: TokenType.String, value, position: start });
            continue;
        }
        // Identifiers and keywords
        if (isAlpha(ch)) {
            const start = pos;
            while (pos < input.length && isAlphaNumeric(input[pos])) {
                pos++;
            }
            const word = input.slice(start, pos);
            if (word === "true" || word === "false") {
                tokens.push({ type: TokenType.Boolean, value: word, position: start });
            }
            else if (word === "null") {
                tokens.push({ type: TokenType.Null, value: word, position: start });
            }
            else {
                tokens.push({
                    type: TokenType.Identifier,
                    value: word,
                    position: start,
                });
            }
            continue;
        }
        throw new ExpressionError(`Unexpected character: ${ch}`, pos);
    }
    tokens.push({ type: TokenType.EOF, value: "", position: pos });
    return tokens;
}
// -----------------------------------------------------------------------------
// Pratt Parser
// -----------------------------------------------------------------------------
export function parse(tokens) {
    let pos = 0;
    let depth = 0;
    function peek() {
        const token = tokens[pos];
        if (!token) {
            throw new ExpressionError("Unexpected end of expression");
        }
        return token;
    }
    function advance() {
        const token = peek();
        pos++;
        return token;
    }
    function expect(type) {
        const token = peek();
        if (token.type !== type) {
            throw new ExpressionError(`Expected ${type} but got ${token.type}`, token.position);
        }
        return advance();
    }
    function parseExpression(precedence) {
        depth++;
        if (depth > MAX_AST_DEPTH) {
            throw new ExpressionError("Expression too deeply nested");
        }
        let left = parsePrefix();
        while (precedence < getInfixPrecedence(peek().type)) {
            left = parseInfix(left);
        }
        depth--;
        return left;
    }
    function parsePrefix() {
        const token = advance();
        switch (token.type) {
            case TokenType.Number:
                return { type: "Literal", value: Number(token.value) };
            case TokenType.String:
                return { type: "Literal", value: token.value };
            case TokenType.Boolean:
                return { type: "Literal", value: token.value === "true" };
            case TokenType.Null:
                return { type: "Literal", value: null };
            case TokenType.Identifier:
                return { type: "Identifier", name: token.value };
            case TokenType.Bang: {
                const operand = parseExpression(Precedence.Unary);
                return { type: "UnaryExpression", operator: "!", operand };
            }
            case TokenType.LeftParen: {
                const expr = parseExpression(Precedence.None);
                expect(TokenType.RightParen);
                return expr;
            }
            default:
                throw new ExpressionError(`Unexpected token: ${token.type}`, token.position);
        }
    }
    function parseInfix(left) {
        const token = peek();
        switch (token.type) {
            case TokenType.EqualEqual:
            case TokenType.BangEqual:
            case TokenType.Less:
            case TokenType.Greater:
            case TokenType.LessEqual:
            case TokenType.GreaterEqual:
            case TokenType.AmpAmp:
            case TokenType.PipePipe: {
                const prec = getInfixPrecedence(token.type);
                advance();
                const right = parseExpression(prec);
                return {
                    type: "BinaryExpression",
                    operator: token.value,
                    left,
                    right,
                };
            }
            case TokenType.Dot: {
                advance(); // consume dot
                const propToken = expect(TokenType.Identifier);
                // Check if this is a method call: identifier followed by LeftParen
                if (peek().type === TokenType.LeftParen) {
                    advance(); // consume '('
                    const args = [];
                    if (peek().type !== TokenType.RightParen) {
                        args.push(parseExpression(Precedence.None));
                        while (peek().type === TokenType.Comma) {
                            advance(); // consume ','
                            args.push(parseExpression(Precedence.None));
                        }
                    }
                    expect(TokenType.RightParen);
                    return {
                        type: "CallExpression",
                        callee: left,
                        property: propToken.value,
                        args,
                    };
                }
                return {
                    type: "MemberExpression",
                    object: left,
                    property: propToken.value,
                };
            }
            case TokenType.Question: {
                advance(); // consume '?'
                const consequent = parseExpression(Precedence.None);
                expect(TokenType.Colon);
                const alternate = parseExpression(Precedence.Ternary);
                return {
                    type: "ConditionalExpression",
                    test: left,
                    consequent,
                    alternate,
                };
            }
            default:
                throw new ExpressionError(`Unexpected infix token: ${token.type}`, token.position);
        }
    }
    const result = parseExpression(Precedence.None);
    if (peek().type !== TokenType.EOF) {
        throw new ExpressionError(`Unexpected token after expression: ${peek().type}`, peek().position);
    }
    return result;
}
// -----------------------------------------------------------------------------
// Delimiter Extraction
// -----------------------------------------------------------------------------
function extractExpression(template) {
    const trimmed = template.trim();
    if (!trimmed.startsWith("{{") || !trimmed.endsWith("}}")) {
        throw new ExpressionError("Expression must be wrapped in {{ }} delimiters");
    }
    return trimmed.slice(2, -2).trim();
}
// -----------------------------------------------------------------------------
// Tree-Walk Evaluator
// -----------------------------------------------------------------------------
function evaluateNode(node, context) {
    switch (node.type) {
        case "Literal":
            return node.value;
        case "Identifier":
            return context[node.name];
        case "MemberExpression": {
            const obj = evaluateNode(node.object, context);
            if (obj === null || obj === undefined) {
                return undefined;
            }
            return obj[node.property];
        }
        case "BinaryExpression": {
            // Short-circuit for logical operators
            if (node.operator === "&&") {
                const leftVal = evaluateNode(node.left, context);
                if (!leftVal)
                    return leftVal;
                return evaluateNode(node.right, context);
            }
            if (node.operator === "||") {
                const leftVal = evaluateNode(node.left, context);
                if (leftVal)
                    return leftVal;
                return evaluateNode(node.right, context);
            }
            const left = evaluateNode(node.left, context);
            const right = evaluateNode(node.right, context);
            switch (node.operator) {
                case "==":
                    return left == right;
                case "!=":
                    return left != right;
                case "<":
                    return left < right;
                case ">":
                    return left > right;
                case "<=":
                    return left <= right;
                case ">=":
                    return left >= right;
                default:
                    throw new ExpressionError(`Unknown operator: ${node.operator}`);
            }
        }
        case "UnaryExpression": {
            const operand = evaluateNode(node.operand, context);
            if (node.operator === "!") {
                return !operand;
            }
            throw new ExpressionError(`Unknown unary operator: ${node.operator}`);
        }
        case "ConditionalExpression": {
            const test = evaluateNode(node.test, context);
            return test ? evaluateNode(node.consequent, context) : evaluateNode(node.alternate, context);
        }
        case "CallExpression": {
            const target = evaluateNode(node.callee, context);
            if (!Array.isArray(target)) {
                throw new ExpressionError(`Cannot call .${node.property}() on non-array value`);
            }
            const evaluatedArgs = node.args.map((arg) => evaluateNode(arg, context));
            switch (node.property) {
                case "contains":
                    return target.includes(evaluatedArgs[0]);
                case "every": {
                    if (evaluatedArgs.length === 0) {
                        return target.every(Boolean);
                    }
                    const propName = evaluatedArgs[0];
                    return target.every((item) => item[propName]);
                }
                case "some": {
                    if (evaluatedArgs.length === 0) {
                        return target.some(Boolean);
                    }
                    const propName = evaluatedArgs[0];
                    return target.some((item) => item[propName]);
                }
                default:
                    throw new ExpressionError(`Unknown method: .${node.property}()`);
            }
        }
    }
}
// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------
export function evaluate(template, context) {
    const expr = extractExpression(template);
    const tokens = tokenize(expr);
    const ast = parse(tokens);
    return evaluateNode(ast, context);
}
//# sourceMappingURL=expression.js.map