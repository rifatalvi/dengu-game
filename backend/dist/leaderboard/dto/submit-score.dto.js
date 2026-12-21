"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubmitScoreDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
class SubmitScoreDto {
    name;
    score;
    zapped;
    maxCombo = 0;
    sessionToken;
    wantsPrize = false;
    phone;
    email;
    university;
}
exports.SubmitScoreDto = SubmitScoreDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'Rifat Alvi', maxLength: 20 }),
    (0, class_validator_1.IsString)(),
    (0, class_transformer_1.Transform)(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    (0, class_validator_1.MinLength)(1, { message: 'Please enter your name' }),
    (0, class_validator_1.MaxLength)(20, { message: 'Name must be at most 20 characters' }),
    __metadata("design:type", String)
], SubmitScoreDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 420 }),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(10000),
    __metadata("design:type", Number)
], SubmitScoreDto.prototype, "score", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 18 }),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(500),
    __metadata("design:type", Number)
], SubmitScoreDto.prototype, "zapped", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 7 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(500),
    __metadata("design:type", Number)
], SubmitScoreDto.prototype, "maxCombo", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Signed token returned by POST /api/game/start' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(20),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], SubmitScoreDto.prototype, "sessionToken", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Set true if player opts in to provide contact info for prizes',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], SubmitScoreDto.prototype, "wantsPrize", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: '01712345678' }),
    (0, class_validator_1.ValidateIf)((o) => Boolean(o.wantsPrize)),
    (0, class_validator_1.IsString)(),
    (0, class_transformer_1.Transform)(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    (0, class_validator_1.Matches)(/^[+\d][\d\s\-()]{6,20}$/, {
        message: 'Please enter a valid phone number',
    }),
    __metadata("design:type", String)
], SubmitScoreDto.prototype, "phone", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'student@uttara.ac.bd' }),
    (0, class_validator_1.ValidateIf)((o) => Boolean(o.wantsPrize)),
    (0, class_validator_1.IsString)(),
    (0, class_transformer_1.Transform)(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value),
    (0, class_validator_1.IsEmail)({}, { message: 'Please enter a valid email address' }),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], SubmitScoreDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: 'Uttara University' }),
    (0, class_validator_1.ValidateIf)((o) => Boolean(o.wantsPrize)),
    (0, class_validator_1.IsString)(),
    (0, class_transformer_1.Transform)(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    (0, class_validator_1.MinLength)(2, { message: 'Please enter your university name' }),
    (0, class_validator_1.MaxLength)(100, { message: 'University name must be at most 100 characters' }),
    __metadata("design:type", String)
], SubmitScoreDto.prototype, "university", void 0);
//# sourceMappingURL=submit-score.dto.js.map