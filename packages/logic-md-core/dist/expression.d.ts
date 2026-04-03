export declare class ExpressionError extends Error {
    readonly position?: number;
    constructor(message: string, position?: number);
}
export declare enum TokenType {
    Number = "Number",
    String = "String",
    Boolean = "Boolean",
    Null = "Null",
    Identifier = "Identifier",
    Dot = "Dot",
    EqualEqual = "EqualEqual",
    BangEqual = "BangEqual",
    Less = "Less",
    Greater = "Greater",
    LessEqual = "LessEqual",
    GreaterEqual = "GreaterEqual",
    AmpAmp = "AmpAmp",
    PipePipe = "PipePipe",
    Bang = "Bang",
    Question = "Question",
    Colon = "Colon",
    LeftParen = "LeftParen",
    RightParen = "RightParen",
    Comma = "Comma",
    EOF = "EOF"
}
export interface Token {
    type: TokenType;
    value: string;
    position: number;
}
export interface LiteralNode {
    type: "Literal";
    value: unknown;
}
export interface IdentifierNode {
    type: "Identifier";
    name: string;
}
export interface MemberExpressionNode {
    type: "MemberExpression";
    object: ASTNode;
    property: string;
}
export interface BinaryExpressionNode {
    type: "BinaryExpression";
    operator: string;
    left: ASTNode;
    right: ASTNode;
}
export interface UnaryExpressionNode {
    type: "UnaryExpression";
    operator: string;
    operand: ASTNode;
}
export interface ConditionalExpressionNode {
    type: "ConditionalExpression";
    test: ASTNode;
    consequent: ASTNode;
    alternate: ASTNode;
}
export interface CallExpressionNode {
    type: "CallExpression";
    callee: ASTNode;
    property: string;
    args: ASTNode[];
}
export type ASTNode = LiteralNode | IdentifierNode | MemberExpressionNode | BinaryExpressionNode | UnaryExpressionNode | ConditionalExpressionNode | CallExpressionNode;
export declare function tokenize(input: string): Token[];
export declare function parse(tokens: Token[]): ASTNode;
export type ExpressionContext = Record<string, unknown>;
export declare function evaluate(template: string, context: ExpressionContext): unknown;
//# sourceMappingURL=expression.d.ts.map